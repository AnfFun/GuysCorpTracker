-- LOCAL DEVELOPMENT ONLY. Applied by `supabase db reset` on the local stack, never in production.
-- Three test partners share one local test password: BoQz0VEC83py9X3oH8
-- (production accounts are created by hand, see supabase/setup-production.sql).

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('BoQz0VEC83py9X3oH8', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from (values
  ('00000000-0000-4000-8000-000000000001'::uuid, 'vlad@test.local'),
  ('00000000-0000-4000-8000-000000000002'::uuid, 'max@test.local'),
  ('00000000-0000-4000-8000-000000000003'::uuid, 'bogdan@test.local')
) as u (id, email);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users where email like '%@test.local';

insert into public.profiles (id, slug, display_name, initial, is_owner) values
  ('00000000-0000-4000-8000-000000000001', 'vlad', 'Vlad', 'V', true),
  ('00000000-0000-4000-8000-000000000002', 'max', 'Max', 'M', false),
  ('00000000-0000-4000-8000-000000000003', 'bogdan', 'Bogdan', 'B', false);

insert into public.lines (id, name) values ('00000000-0000-4000-8000-0000000000a1', 'WoWForever');

insert into public.bots (id, line_id, name, vm, color) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 'Alliance-PvP-Europe', 'Project_08122258', '#d63c47'),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a1', 'Alliance-PvE-Europe', 'Project_11120132', '#cfc7bd');

insert into public.share_periods (id, starts_on) values ('00000000-0000-4000-8000-0000000000c1', '2026-01-01');
insert into public.share_period_parts (period_id, profile_id, pct) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000001', 50),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000002', 25),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000003', 25);
