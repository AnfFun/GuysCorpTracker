-- Messages from one partner to another, sent and shown by the assistant. Only the two of them see one. It is never
-- changed: the one it is for marks it read, and the one who sent it can take it back until then.

create table public.partner_notes (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null default auth.uid() references public.profiles (id),
  to_id uuid not null references public.profiles (id),
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint partner_notes_to_another check (from_id <> to_id),
  constraint partner_notes_body check (length(btrim(body)) between 1 and 2000 and length(body) <= 2000)
);
create index on public.partner_notes (to_id, created_at);
create index on public.partner_notes (from_id, created_at);

revoke all on public.partner_notes from anon, public, authenticated;
grant select, delete on public.partner_notes to authenticated;
grant insert (to_id, body) on public.partner_notes to authenticated;
grant update (read_at) on public.partner_notes to authenticated;
alter table public.partner_notes enable row level security;

create policy "partners read their messages" on public.partner_notes for select to authenticated
  using ((select auth.uid()) in (from_id, to_id) and (select public.is_partner()));
create policy "partners write as themselves" on public.partner_notes for insert to authenticated
  with check (from_id = (select auth.uid()) and read_at is null and (select public.is_partner()));
create policy "partners mark what is for them as read" on public.partner_notes for update to authenticated
  using (to_id = (select auth.uid()) and (select public.is_partner()))
  with check (to_id = (select auth.uid()) and (select public.is_partner()));
create policy "partners take back what is not read" on public.partner_notes for delete to authenticated
  using (from_id = (select auth.uid()) and read_at is null and (select public.is_partner()));
