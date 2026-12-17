-- Subscriptions and services are shared costs: they count in everyone's share at once, and a payout returns them
-- to whoever paid by itself. Other spending is still returned only when Vlad picks it in a payout.
-- Payouts no longer carry a G2G withdrawal fee: whatever reaches each partner is what it is.

update public.expenses set kind = 'other' where kind = 'inv';
alter table public.expenses drop constraint expenses_kind_check;
alter table public.expenses add constraint expenses_kind_check check (kind in ('sub', 'services', 'other', 'fee'));

alter table public.payouts drop column fee_pct, drop column fee_fixed_eur;

drop function public.save_payout(uuid, date, numeric, text, uuid[], numeric, numeric);

-- Records or updates a payout. p_expense_ids are the Other expenses Vlad picked.
-- A new payout also returns every subscription and service waiting and dated on or before it. Editing a payout keeps
-- the ones it returns (unless it now comes before them) and takes no new ones: they wait for the next payout.
-- p_shared_ids is for Undo: the subscriptions and services the deleted payout returned, to bring back exactly those.
create function public.save_payout(p_id uuid, p_date date, p_amount numeric, p_note text, p_expense_ids uuid[],
  p_shared_ids uuid[] default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[] := coalesce(p_expense_ids, '{}');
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
             where id = any(ids || shared) and payout_id is not null and payout_id is distinct from p_id) then
    raise exception 'An expense you picked is already returned in another payout';
  end if;

  if is_new then
    insert into public.payouts (id, date, amount_eur, note)
      values (coalesce(p_id, gen_random_uuid()), p_date, p_amount, coalesce(p_note, ''))
      returning id into pid;
  else
    update public.payouts set date = p_date, amount_eur = p_amount, note = coalesce(p_note, '') where id = p_id;
    pid := p_id;
  end if;

  -- Other expenses no longer picked wait again.
  update public.expenses set payout_id = null
    where payout_id = pid and kind not in ('sub', 'services') and not (id = any(ids));
  update public.expenses set payout_id = pid where id = any(ids);
  if p_shared_ids is not null then
    update public.expenses set payout_id = null
      where payout_id = pid and kind in ('sub', 'services') and not (id = any(shared));
    update public.expenses set payout_id = pid where id = any(shared);
  else
    update public.expenses set payout_id = null
      where payout_id = pid and kind in ('sub', 'services') and date > p_date;
    if is_new then
      update public.expenses set payout_id = pid
        where payout_id is null and kind in ('sub', 'services') and date <= p_date;
    end if;
  end if;

  if (select coalesce(sum(amount_eur), 0) from public.expenses where payout_id = pid) > p_amount then
    raise exception 'The expenses returned add up to more than the payout';
  end if;
  return pid;
end $$;
revoke execute on function public.save_payout(uuid, date, numeric, text, uuid[], uuid[]) from anon, public;
grant execute on function public.save_payout(uuid, date, numeric, text, uuid[], uuid[]) to authenticated;

-- Deletes a payout (its expenses wait again) and returns it, so Undo can save it back: its Other expenses in
-- expense_ids, its subscriptions and services in shared_ids.
create or replace function public.delete_payout(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.payouts;
  ids uuid[];
  shared uuid[];
begin
  if not public.is_owner() then
    raise exception 'Only the owner can delete payouts' using errcode = '42501';
  end if;
  select * into p from public.payouts where id = p_id;
  if not found then
    raise exception 'This payout no longer exists';
  end if;
  select coalesce(array_agg(id order by date, id), '{}') into ids from public.expenses
    where payout_id = p_id and kind not in ('sub', 'services');
  select coalesce(array_agg(id order by date, id), '{}') into shared from public.expenses
    where payout_id = p_id and kind in ('sub', 'services');
  delete from public.payouts where id = p_id;
  return jsonb_build_object('id', p.id, 'date', p.date, 'amount_eur', p.amount_eur, 'note', p.note,
    'expense_ids', to_jsonb(ids), 'shared_ids', to_jsonb(shared));
end $$;
