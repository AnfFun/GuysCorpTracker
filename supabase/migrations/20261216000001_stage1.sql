-- WoWForever Farm, stage 1: partners, bots, farm entries, deals, expenses and share periods.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  slug text not null unique check (slug in ('vlad', 'max', 'bogdan')),
  display_name text not null,
  initial text not null check (char_length(initial) between 1 and 2),
  tax_pct numeric(5,2) check (tax_pct is null or (tax_pct >= 0 and tax_pct <= 100)),
  is_owner boolean not null default false
);

create table public.lines (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_live boolean not null default true
);

create table public.bots (
  id uuid primary key default gen_random_uuid(),
  line_id uuid not null references public.lines (id) on delete restrict,
  name text not null check (char_length(trim(name)) > 0),
  vm text,
  color text not null,
  archived_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.farm_entries (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots (id) on delete restrict,
  date date not null,
  gold_per_hour numeric(12,4) not null check (gold_per_hour >= 0),
  hours numeric(4,2) not null check (hours >= 0 and hours <= 24),
  note text not null default '',
  created_by uuid default auth.uid() references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bot_id, date)
);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots (id) on delete restrict,
  occurred_at timestamptz not null,
  gold_qty numeric(14,4) not null check (gold_qty > 0),
  amount_eur numeric(12,2) not null check (amount_eur > 0),
  status text not null default 'done' check (status in ('done', 'in_progress')),
  source text not null default 'manual' check (source in ('manual', 'g2g')),
  g2g_order_no text,
  created_by uuid default auth.uid() references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  amount_eur numeric(12,2) not null check (amount_eur > 0),
  kind text not null check (kind in ('sub', 'inv', 'other', 'fee')),
  note text not null default '',
  paid_by uuid references public.profiles (id),
  created_by uuid default auth.uid() references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.share_periods (
  id uuid primary key default gen_random_uuid(),
  starts_on date not null unique,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.share_period_parts (
  period_id uuid not null references public.share_periods (id) on delete cascade,
  profile_id uuid not null references public.profiles (id),
  pct numeric(5,2) not null check (pct >= 0 and pct <= 100),
  primary key (period_id, profile_id)
);

create index on public.farm_entries (date);
create index on public.deals (occurred_at);
create index on public.expenses (date);

-- Audit: who changed a row last, and when.
create function public.touch_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;

create trigger touch before update on public.bots for each row execute function public.touch_row();
create trigger touch before update on public.farm_entries for each row execute function public.touch_row();
create trigger touch before update on public.deals for each row execute function public.touch_row();
create trigger touch before update on public.expenses for each row execute function public.touch_row();

-- A partner is a signed-in user with a profile row.
create function public.is_partner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()));
$$;
revoke execute on function public.is_partner() from anon, public;
grant execute on function public.is_partner() to authenticated;

-- Access: nothing for anon; partners read everything and write the data tables.
revoke all on public.profiles, public.lines, public.bots, public.farm_entries, public.deals,
  public.expenses, public.share_periods, public.share_period_parts from anon, public;
-- Grants are explicit so the site doesn't depend on the platform auto-exposing new tables.
revoke all on public.profiles, public.lines, public.bots, public.farm_entries, public.deals,
  public.expenses, public.share_periods, public.share_period_parts from authenticated;
grant select, insert, update, delete on public.bots, public.farm_entries, public.deals, public.expenses to authenticated;
grant select on public.profiles, public.lines, public.share_periods, public.share_period_parts to authenticated;

alter table public.profiles enable row level security;
alter table public.lines enable row level security;
alter table public.bots enable row level security;
alter table public.farm_entries enable row level security;
alter table public.deals enable row level security;
alter table public.expenses enable row level security;
alter table public.share_periods enable row level security;
alter table public.share_period_parts enable row level security;

create policy "partners read profiles" on public.profiles for select to authenticated using ((select public.is_partner()));
create policy "partners edit their own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant update (display_name, initial, tax_pct) on public.profiles to authenticated;

create policy "partners read lines" on public.lines for select to authenticated using ((select public.is_partner()));

create policy "partners read share periods" on public.share_periods for select to authenticated using ((select public.is_partner()));
create policy "partners read share parts" on public.share_period_parts for select to authenticated using ((select public.is_partner()));

create policy "partners manage bots" on public.bots for all to authenticated
  using ((select public.is_partner())) with check ((select public.is_partner()));
create policy "partners manage farm entries" on public.farm_entries for all to authenticated
  using ((select public.is_partner())) with check ((select public.is_partner()));
create policy "partners manage deals" on public.deals for all to authenticated
  using ((select public.is_partner())) with check ((select public.is_partner()));
create policy "partners manage expenses" on public.expenses for all to authenticated
  using ((select public.is_partner())) with check ((select public.is_partner()));

-- Shares change only here: a new period from today in Kyiv, all three partners, exactly 100%.
create function public.set_shares(parts jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Kyiv')::date;
  pid uuid;
  total numeric;
begin
  if not public.is_partner() then
    raise exception 'Only partners can change shares' using errcode = '42501';
  end if;
  if jsonb_typeof(parts) <> 'array'
     or jsonb_array_length(parts) <> (select count(*) from public.profiles)
     or exists (select 1 from public.profiles p
                where not exists (select 1 from jsonb_array_elements(parts) e where (e->>'profile_id')::uuid = p.id)) then
    raise exception 'Give a share for each of the partners';
  end if;
  if exists (select 1 from jsonb_array_elements(parts) e where (e->>'pct')::numeric < 0) then
    raise exception 'Shares cannot be negative';
  end if;
  select sum((e->>'pct')::numeric) into total from jsonb_array_elements(parts) e;
  if total <> 100 then
    raise exception 'Shares must add up to 100%%, not %', total;
  end if;

  delete from public.share_periods where starts_on = today;
  insert into public.share_periods (starts_on, created_by) values (today, auth.uid()) returning id into pid;
  insert into public.share_period_parts (period_id, profile_id, pct)
    select pid, (e->>'profile_id')::uuid, (e->>'pct')::numeric from jsonb_array_elements(parts) e;
  return pid;
end $$;

revoke execute on function public.set_shares(jsonb) from anon, public;
grant execute on function public.set_shares(jsonb) to authenticated;
