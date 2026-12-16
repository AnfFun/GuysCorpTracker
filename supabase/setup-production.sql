-- PRODUCTION SETUP. Run once in the Supabase SQL editor, after:
--   1. the migration in supabase/migrations has been applied (supabase db push, or paste it here first);
--   2. sign-ups are off (Authentication > Sign In / Providers > "Allow new users to sign up" off);
--   3. the three accounts exist (Authentication > Users > Add user, with "Auto Confirm User" on).
-- Replace the three emails below, then run the whole file.

with emails (slug, email, display_name, initial, is_owner) as (values
  ('vlad',   'VLAD_EMAIL_HERE',   'Vlad',   'V', true),
  ('max',    'MAX_EMAIL_HERE',    'Max',    'M', false),
  ('bogdan', 'BOGDAN_EMAIL_HERE', 'Bogdan', 'B', false)
)
insert into public.profiles (id, slug, display_name, initial, is_owner)
select u.id, e.slug, e.display_name, e.initial, e.is_owner
from emails e join auth.users u on lower(u.email) = lower(e.email);

do $$ begin
  if (select count(*) from public.profiles) <> 3 then
    raise exception 'Expected 3 profiles: check that the three emails match existing users';
  end if;
end $$;

insert into public.lines (name) values ('WoWForever');

insert into public.bots (line_id, name, vm, color)
select l.id, b.name, b.vm, b.color from public.lines l,
  (values ('Alliance-PvP-Europe', 'Project_08122258', '#d63c47'),
          ('Alliance-PvE-Europe', 'Project_11120132', '#cfc7bd')) as b (name, vm, color)
where l.name = 'WoWForever';

with p as (insert into public.share_periods (starts_on) values ('2026-01-01') returning id)
insert into public.share_period_parts (period_id, profile_id, pct)
select p.id, pr.id, case pr.slug when 'vlad' then 50 else 25 end from p, public.profiles pr;
