-- Subscriptions and services are shared costs: they count in everyone's share at once, and a payout returns them
-- to whoever paid by itself. Other spending is still returned only when Vlad picks it in a payout.
-- Payouts no longer carry a G2G withdrawal fee: whatever reaches each partner is what it is.

update public.expenses set kind = 'other' where kind = 'inv';
alter table public.expenses drop constraint expenses_kind_check;
alter table public.expenses add constraint expenses_kind_check check (kind in ('sub', 'services', 'other', 'fee'));

alter table public.payouts drop column fee_pct, drop column fee_fixed_eur;

drop function public.save_payout(uuid, date, numeric, text, uuid[], numeric, numeric);

-- Records or updates a payout. p_expense_ids are the Other expenses Vlad picked; every subscription and service
-- still waiting and dated on or before the payout is returned by it too.
create function public.save_payout(p_id uuid, p_date date, p_amount numeric, p_note text, p_expense_ids uuid[])
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[] := coalesce(p_expense_ids, '{}');
  pid uuid;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can record payouts' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter the amount';
  end if;
  -- Lock the picked expenses and the shared costs this payout returns, so a second save or an edit waits for this one.
  perform 1 from public.expenses
    where id = any(ids) or (payout_id is null and kind in ('sub', 'services') and date <= p_date)
    for update;
  if (select count(*) from public.expenses where id = any(ids)) <> (select count(distinct x) from unnest(ids) x) then
    raise exception 'An expense you picked no longer exists';
  end if;
  if exists (select 1 from public.expenses where id = any(ids) and kind in ('sub', 'services')) then
    raise exception 'Subscriptions and services are returned automatically';
  end if;
  if exists (select 1 from public.expenses
             where id = any(ids) and payout_id is not null and payout_id is distinct from p_id) then
    raise exception 'An expense you picked is already returned in another payout';
  end if;

  if p_id is not null and exists (select 1 from public.payouts where id = p_id) then
    update public.payouts set date = p_date, amount_eur = p_amount, note = coalesce(p_note, '') where id = p_id;
    pid := p_id;
  else
    insert into public.payouts (id, date, amount_eur, note)
      values (coalesce(p_id, gen_random_uuid()), p_date, p_amount, coalesce(p_note, ''))
      returning id into pid;
  end if;

  -- Other expenses no longer picked wait again; shared costs stay with the payout unless it now comes before them.
  update public.expenses set payout_id = null
    where payout_id = pid
      and ((kind not in ('sub', 'services') and not (id = any(ids))) or (kind in ('sub', 'services') and date > p_date));
  update public.expenses set payout_id = pid where id = any(ids);
  update public.expenses set payout_id = pid where payout_id is null and kind in ('sub', 'services') and date <= p_date;

  if (select coalesce(sum(amount_eur), 0) from public.expenses where payout_id = pid) > p_amount then
    raise exception 'The expenses returned add up to more than the payout';
  end if;
  return pid;
end $$;
revoke execute on function public.save_payout(uuid, date, numeric, text, uuid[]) from anon, public;
grant execute on function public.save_payout(uuid, date, numeric, text, uuid[]) to authenticated;

-- Deletes a payout (its expenses wait again) and returns it, so Undo can save it back. Only its Other expenses are
-- listed: saving the payout again returns the subscriptions and services by itself.
create or replace function public.delete_payout(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.payouts;
  ids uuid[];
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
  delete from public.payouts where id = p_id;
  return jsonb_build_object('id', p.id, 'date', p.date, 'amount_eur', p.amount_eur, 'note', p.note,
    'expense_ids', to_jsonb(ids));
end $$;
