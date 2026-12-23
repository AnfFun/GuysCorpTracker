-- File transfer: texts and screenshots the partners pass to each other. A row is one text or one screenshot;
-- the screenshot itself is a file in the private "transfers" bucket.

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  body text check (char_length(body) between 1 and 100000),
  image_path text unique,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  check (num_nonnulls(body, image_path) = 1)
);
create index on public.transfers (created_at desc);

-- Same access as the other tables: nothing for anon, partners read, add and delete. Items are never edited.
revoke all on public.transfers from anon, public, authenticated;
grant select, insert, delete on public.transfers to authenticated;
alter table public.transfers enable row level security;
create policy "partners read transfers" on public.transfers for select to authenticated using ((select public.is_partner()));
create policy "partners add transfers" on public.transfers for insert to authenticated with check ((select public.is_partner()));
create policy "partners delete transfers" on public.transfers for delete to authenticated using ((select public.is_partner()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('transfers', 'transfers', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

create policy "partners read transfer files" on storage.objects for select to authenticated
  using (bucket_id = 'transfers' and (select public.is_partner()));
create policy "partners add transfer files" on storage.objects for insert to authenticated
  with check (bucket_id = 'transfers' and (select public.is_partner()));
create policy "partners delete transfer files" on storage.objects for delete to authenticated
  using (bucket_id = 'transfers' and (select public.is_partner()));
