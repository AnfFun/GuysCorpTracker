-- Gold is sold on more than one marketplace now: every deal and every payout says which platform its money is on.
-- Everything entered so far is on G2G. A new platform is one more value in both checks and in src/lib/platforms.ts.
alter table public.deals add column platform text not null default 'g2g'
  constraint deals_platform_check check (platform in ('g2g', 'eldorado'));
alter table public.payouts add column platform text not null default 'g2g'
  constraint payouts_platform_check check (platform in ('g2g', 'eldorado'));

drop function public.save_payout(uuid, date, numeric, text, jsonb, uuid[]);

-- As before, and p_platform is where the money was withdrawn from. Without it (a tab with the site from before
-- platforms) a new payout is from G2G and an edited one keeps its platform.
-- p_returns is how much the payout returns of each Other expense Vlad picked:
-- [{"expense_id": …, "amount_eur": …}], at most what is left of each.
-- A new payout also returns every subscription and service waiting and dated on or before it, whichever platform it
-- is from. Editing a payout keeps the ones it returns (unless it now comes before them) and takes no new ones.
-- p_shared_ids is for Undo: the subscriptions and services the deleted payout returned, to bring back exactly those.
create function public.save_payout(p_id uuid, p_date date, p_amount numeric, p_note text, p_returns jsonb,
  p_shared_ids uuid[] default null, p_platform text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  rets jsonb := coalesce(p_returns, '[]'::jsonb);
  ids uuid[];
  shared uuid[] := coalesce(p_shared_ids, '{}');
  is_new boolean;
  pid uuid;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can record payouts' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter the amount';
  end if;
  if jsonb_typeof(rets) <> 'array' then
    raise exception 'Say how much to return of each expense';
  end if;
  ids := array(select (r->>'expense_id')::uuid from jsonb_array_elements(rets) r);
  if exists (select 1 from jsonb_array_elements(rets) r
             where (r->>'amount_eur') is null or round((r->>'amount_eur')::numeric, 2) <= 0) then
    raise exception 'Enter how much to return';
  end if;
  if (select count(distinct x) from unnest(ids) x) <> coalesce(array_length(ids, 1), 0) then
    raise exception 'An expense is listed twice';
  end if;
  is_new := p_id is null or not exists (select 1 from public.payouts where id = p_id);
  -- Lock what this payout returns, so a second save or an edit waits for this one.
  perform 1 from public.expenses
    where id = any(ids) or id = any(shared)
       or (is_new and p_shared_ids is null and payout_id is null and kind in ('sub', 'services') and date <= p_date)
    for update;
  if (select count(*) from public.expenses where id = any(ids || shared))
     <> (select count(distinct x) from unnest(ids || shared) x) then
    raise exception 'An expense you picked no longer exists';
  end if;
  if exists (select 1 from public.expenses where id = any(ids) and kind in ('sub', 'services')) then
    raise exception 'Subscriptions and services are returned automatically';
  end if;
  if exists (select 1 from public.expenses where id = any(shared) and kind not in ('sub', 'services')) then
    raise exception 'Only subscriptions and services are brought back with a payout that way';
  end if;
  if exists (select 1 from public.expenses
             where id = any(shared) and payout_id is not null and payout_id is distinct from p_id) then
    raise exception 'An expense you picked is already returned in another payout';
  end if;
  -- What is left of an expense: its amount less what other payouts returned of it (this payout's own part is redone).
  if exists (
    select 1 from jsonb_array_elements(rets) r
      join public.expenses x on x.id = (r->>'expense_id')::uuid
    where round((r->>'amount_eur')::numeric, 2) > x.amount_eur - coalesce((
      select sum(pr.amount_eur) from public.payout_returns pr
      where pr.expense_id = x.id and pr.payout_id is distinct from p_id), 0)
  ) then
    raise exception 'That is more than is left to return of an expense';
  end if;

  if is_new then
    insert into public.payouts (id, date, amount_eur, note, platform)
      values (coalesce(p_id, gen_random_uuid()), p_date, p_amount, coalesce(p_note, ''), coalesce(p_platform, 'g2g'))
      returning id into pid;
  else
    update public.payouts set date = p_date, amount_eur = p_amount, note = coalesce(p_note, ''),
      platform = coalesce(p_platform, platform) where id = p_id;
    pid := p_id;
  end if;

  delete from public.payout_returns where payout_id = pid;
  insert into public.payout_returns (payout_id, expense_id, amount_eur)
    select pid, (r->>'expense_id')::uuid, round((r->>'amount_eur')::numeric, 2) from jsonb_array_elements(rets) r;
  if p_shared_ids is not null then
    update public.expenses set payout_id = null where payout_id = pid and not (id = any(shared));
    update public.expenses set payout_id = pid where id = any(shared);
  else
    update public.expenses set payout_id = null where payout_id = pid and date > p_date;
    if is_new then
      update public.expenses set payout_id = pid
        where payout_id is null and kind in ('sub', 'services') and date <= p_date;
    end if;
  end if;

  if (select coalesce(sum(amount_eur), 0) from public.expenses where payout_id = pid)
     + (select coalesce(sum(amount_eur), 0) from public.payout_returns where payout_id = pid) > p_amount then
    raise exception 'The expenses returned add up to more than the payout';
  end if;
  return pid;
end $$;
revoke execute on function public.save_payout(uuid, date, numeric, text, jsonb, uuid[], text) from anon, public;
grant execute on function public.save_payout(uuid, date, numeric, text, jsonb, uuid[], text) to authenticated;

-- Deletes a payout (its expenses wait again) and returns it, so Undo can save it back: what it returned of Other
-- spending in returns, its subscriptions and services in shared_ids, the platform it came from in platform.
create or replace function public.delete_payout(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.payouts;
  rets jsonb;
  shared uuid[];
begin
  if not public.is_owner() then
    raise exception 'Only the owner can delete payouts' using errcode = '42501';
  end if;
  select * into p from public.payouts where id = p_id;
  if not found then
    raise exception 'This payout no longer exists';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('expense_id', r.expense_id, 'amount_eur', r.amount_eur) order by x.date, x.id), '[]')
    into rets from public.payout_returns r join public.expenses x on x.id = r.expense_id where r.payout_id = p_id;
  select coalesce(array_agg(id order by date, id), '{}') into shared from public.expenses where payout_id = p_id;
  delete from public.payouts where id = p_id;
  return jsonb_build_object('id', p.id, 'date', p.date, 'amount_eur', p.amount_eur, 'note', p.note, 'platform', p.platform,
    'returns', rets, 'shared_ids', to_jsonb(shared));
end $$;
