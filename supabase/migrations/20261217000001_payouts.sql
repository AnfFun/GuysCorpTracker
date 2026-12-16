-- Payouts: money Vlad withdraws from G2G. amount_eur is what leaves the G2G balance; G2G's withdrawal fee
-- (a percentage and/or a fixed amount, both optional) comes off it, and the rest is what is shared out.
-- A payout can return expenses partners paid from their own pocket.
-- Only the owner writes payouts, and only through save_payout / delete_payout.

create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and is_owner);
$$;
revoke execute on function public.is_owner() from anon, public;
grant execute on function public.is_owner() to authenticated;

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  amount_eur numeric(12,2) not null check (amount_eur > 0),
  fee_pct numeric(5,2) check (fee_pct is null or (fee_pct >= 0 and fee_pct < 100)),
  fee_fixed_eur numeric(12,2) check (fee_fixed_eur is null or fee_fixed_eur >= 0),
  note text not null default '',
  created_by uuid default auth.uid() references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.payouts (date);
create trigger touch before update on public.payouts for each row execute function public.touch_row();

revoke all on public.payouts from anon, public, authenticated;
grant select on public.payouts to authenticated;
alter table public.payouts enable row level security;
create policy "partners read payouts" on public.payouts for select to authenticated using ((select public.is_partner()));

-- An expense is returned once a payout points at it; deleting the payout makes it wait again.
alter table public.expenses add column payout_id uuid references public.payouts (id) on delete set null;
create index on public.expenses (payout_id);
-- Every expense is a partner's own money.
alter table public.expenses alter column paid_by set not null;

-- payout_id is set only by save_payout: it is left out of the insert and update grants.
revoke insert, update on public.expenses from authenticated;
grant insert (id, date, amount_eur, kind, note, paid_by, created_by, updated_by, created_at, updated_at) on public.expenses to authenticated;
grant update (date, amount_eur, kind, note, paid_by) on public.expenses to authenticated;

-- A returned expense can no longer be edited or deleted.
drop policy "partners manage expenses" on public.expenses;
create policy "partners read expenses" on public.expenses for select to authenticated using ((select public.is_partner()));
create policy "partners add expenses" on public.expenses for insert to authenticated with check ((select public.is_partner()));
create policy "partners edit expenses not yet returned" on public.expenses for update to authenticated
  using ((select public.is_partner()) and payout_id is null) with check ((select public.is_partner()));
create policy "partners delete expenses not yet returned" on public.expenses for delete to authenticated
  using ((select public.is_partner()) and payout_id is null);

-- Creates or updates a payout and marks which expenses it returns. A known id that no longer exists
-- creates the payout with that id, which is how Undo brings a deleted payout back.
create function public.save_payout(p_id uuid, p_date date, p_amount numeric, p_note text, p_expense_ids uuid[],
  p_fee_pct numeric default null, p_fee_fixed numeric default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[] := coalesce(p_expense_ids, '{}');
  pid uuid;
  received numeric;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can record payouts' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter the amount';
  end if;
  received := p_amount - round(p_amount * coalesce(p_fee_pct, 0) / 100 + coalesce(p_fee_fixed, 0), 2);
  if received <= 0 then
    raise exception 'The fee takes the whole payout';
  end if;
  -- Lock the picked expenses, so a second save at the same moment or an edit to their amount waits for this one.
  perform 1 from public.expenses where id = any(ids) for update;
  if (select count(*) from public.expenses where id = any(ids)) <> (select count(distinct x) from unnest(ids) x) then
    raise exception 'An expense you picked no longer exists';
  end if;
  if exists (select 1 from public.expenses
             where id = any(ids) and payout_id is not null and payout_id is distinct from p_id) then
    raise exception 'An expense you picked is already returned in another payout';
  end if;
  if (select coalesce(sum(amount_eur), 0) from public.expenses where id = any(ids)) > received then
    raise exception 'The expenses you picked add up to more than the payout';
  end if;

  if p_id is not null and exists (select 1 from public.payouts where id = p_id) then
    update public.payouts set date = p_date, amount_eur = p_amount, fee_pct = p_fee_pct, fee_fixed_eur = p_fee_fixed,
      note = coalesce(p_note, '') where id = p_id;
    pid := p_id;
  else
    insert into public.payouts (id, date, amount_eur, fee_pct, fee_fixed_eur, note)
      values (coalesce(p_id, gen_random_uuid()), p_date, p_amount, p_fee_pct, p_fee_fixed, coalesce(p_note, ''))
      returning id into pid;
  end if;

  update public.expenses set payout_id = null where payout_id = pid and not (id = any(ids));
  update public.expenses set payout_id = pid where id = any(ids);
  return pid;
end $$;
revoke execute on function public.save_payout(uuid, date, numeric, text, uuid[], numeric, numeric) from anon, public;
grant execute on function public.save_payout(uuid, date, numeric, text, uuid[], numeric, numeric) to authenticated;

-- Deletes a payout (its expenses wait again) and returns it, so Undo can save it back.
create function public.delete_payout(p_id uuid) returns jsonb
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
  select coalesce(array_agg(id order by date, id), '{}') into ids from public.expenses where payout_id = p_id;
  delete from public.payouts where id = p_id;
  return jsonb_build_object('id', p.id, 'date', p.date, 'amount_eur', p.amount_eur, 'fee_pct', p.fee_pct,
    'fee_fixed_eur', p.fee_fixed_eur, 'note', p.note, 'expense_ids', to_jsonb(ids));
end $$;
revoke execute on function public.delete_payout(uuid) from anon, public;
grant execute on function public.delete_payout(uuid) to authenticated;
