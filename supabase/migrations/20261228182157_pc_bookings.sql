-- Who uses the shared computer and when. One computer, one person at a time: the database refuses bookings that
-- overlap, so two partners booking at the same moment can't both succeed. Times are half-hour steps.

create table public.pc_bookings (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null default auth.uid() references public.profiles (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint pc_bookings_length check (ends_at > starts_at and ends_at <= starts_at + interval '24 hours'),
  constraint pc_bookings_step check (mod(extract(epoch from starts_at), 1800) = 0 and mod(extract(epoch from ends_at), 1800) = 0),
  -- A range is '[)': one booking can start at the minute another ends.
  constraint pc_bookings_one_at_a_time exclude using gist (tstzrange(starts_at, ends_at) with &&)
);
create index on public.pc_bookings (ends_at);

revoke all on public.pc_bookings from anon, public, authenticated;
grant select, insert, update, delete on public.pc_bookings to authenticated;
alter table public.pc_bookings enable row level security;

-- Partners see every booking and write only their own.
create policy "partners read bookings" on public.pc_bookings for select to authenticated
  using ((select public.is_partner()));
create policy "partners add their own bookings" on public.pc_bookings for insert to authenticated
  with check (profile_id = (select auth.uid()) and (select public.is_partner()));
create policy "partners change their own bookings" on public.pc_bookings for update to authenticated
  using (profile_id = (select auth.uid()) and (select public.is_partner()))
  with check (profile_id = (select auth.uid()) and (select public.is_partner()));
create policy "partners delete their own bookings" on public.pc_bookings for delete to authenticated
  using (profile_id = (select auth.uid()) and (select public.is_partner()));
