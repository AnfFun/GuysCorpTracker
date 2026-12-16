-- Stage 1 database rules. Runs against the local seed (supabase/seed.sql):
-- users vlad ...0001, max ...0002, bogdan ...0003, bots ...00b1 (PvP) and ...00b2 (PvE).
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000ff', 'stranger@test.local');

-- table privileges are explicit, not inherited from platform defaults
select table_privs_are('public', 'deals', 'authenticated', array['SELECT','INSERT','UPDATE','DELETE'], 'partners get exactly CRUD on deals');
select table_privs_are('public', 'farm_entries', 'authenticated', array['SELECT','INSERT','UPDATE','DELETE'], 'partners get exactly CRUD on farm entries');
select table_privs_are('public', 'expenses', 'authenticated', array['SELECT','DELETE'], 'partners get SELECT and DELETE on expenses; insert and update are granted per column');
select table_privs_are('public', 'bots', 'authenticated', array['SELECT','INSERT','UPDATE','DELETE'], 'partners get exactly CRUD on bots');
select table_privs_are('public', 'profiles', 'authenticated', array['SELECT'], 'profiles are read-only apart from three columns');
select table_privs_are('public', 'share_periods', 'authenticated', array['SELECT'], 'share periods are read-only');
select table_privs_are('public', 'deals', 'anon', array[]::text[], 'anon has no privileges on deals');

-- vlad, a partner
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';

select results_eq(
  $$insert into farm_entries (bot_id, date, gold_per_hour, hours) values ('00000000-0000-4000-8000-0000000000b1', '2026-12-01', 10, 12) returning created_by$$,
  array['00000000-0000-4000-8000-000000000001'::uuid],
  'a partner logs a farm entry and is recorded as its author'
);
select throws_ok(
  $$insert into farm_entries (bot_id, date, gold_per_hour, hours) values ('00000000-0000-4000-8000-0000000000b1', '2026-12-01', 5, 5)$$,
  '23505', null,
  'a second entry for the same bot and day is refused'
);
select throws_ok(
  $$insert into farm_entries (bot_id, date, gold_per_hour, hours) values ('00000000-0000-4000-8000-0000000000b2', '2026-12-01', 5, 25)$$,
  '23514', null,
  'more than 24 hours is refused'
);
select results_eq(
  $$insert into deals (bot_id, occurred_at, gold_qty, amount_eur) values ('00000000-0000-4000-8000-0000000000b1', '2026-12-01 10:00+02', 100, 11) returning created_by$$,
  array['00000000-0000-4000-8000-000000000001'::uuid],
  'a partner adds a deal and is recorded as its author'
);
select results_eq(
  $$select status || '/' || source from deals where amount_eur = 11$$,
  array['done/manual'],
  'a new deal is done and manual by default'
);
select throws_ok(
  $$insert into deals (bot_id, occurred_at, gold_qty, amount_eur) values ('00000000-0000-4000-8000-0000000000b1', now(), 0, 11)$$,
  '23514', null,
  'a deal with no gold is refused'
);
select throws_ok(
  $$delete from bots where id = '00000000-0000-4000-8000-0000000000b1'$$,
  '23503', null,
  'a bot with records cannot be deleted'
);
select results_eq(
  $$select count(*) from farm_entries where bot_id = '00000000-0000-4000-8000-0000000000b1'$$,
  array[1::bigint],
  'the refused bot delete left its entries intact'
);

-- shares
select throws_ok(
  $$select set_shares('[{"profile_id":"00000000-0000-4000-8000-000000000001","pct":33.33},{"profile_id":"00000000-0000-4000-8000-000000000002","pct":33.33},{"profile_id":"00000000-0000-4000-8000-000000000003","pct":33.33}]')$$,
  'P0001', null,
  'shares that do not add up to 100 are refused'
);
select lives_ok(
  $$select set_shares('[{"profile_id":"00000000-0000-4000-8000-000000000001","pct":33.33},{"profile_id":"00000000-0000-4000-8000-000000000002","pct":33.33},{"profile_id":"00000000-0000-4000-8000-000000000003","pct":33.34}]')$$,
  'shares of 33.33/33.33/33.34 are accepted'
);
select lives_ok(
  $$select set_shares('[{"profile_id":"00000000-0000-4000-8000-000000000001","pct":40},{"profile_id":"00000000-0000-4000-8000-000000000002","pct":30},{"profile_id":"00000000-0000-4000-8000-000000000003","pct":30}]')$$,
  'shares can be changed again the same day'
);
select results_eq(
  $$select count(*) from share_periods where starts_on = (now() at time zone 'Europe/Kyiv')::date$$,
  array[1::bigint],
  'one share period starts today, in Kyiv'
);
select results_eq(
  $$select pp.pct from share_period_parts pp join share_periods sp on sp.id = pp.period_id
    where sp.starts_on = (now() at time zone 'Europe/Kyiv')::date and pp.profile_id = '00000000-0000-4000-8000-000000000001'$$,
  array[40::numeric],
  'the latest change of the day wins'
);
select throws_ok(
  $$insert into share_periods (starts_on) values ('2027-01-01')$$,
  '42501', null,
  'share periods cannot be written directly'
);

-- max, a partner who is not the owner
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select set_shares('[{"profile_id":"00000000-0000-4000-8000-000000000001","pct":34},{"profile_id":"00000000-0000-4000-8000-000000000002","pct":33},{"profile_id":"00000000-0000-4000-8000-000000000003","pct":33}]')$$,
  '42501', 'Only the owner can change shares',
  'only the owner can change shares'
);
select results_eq(
  $$select pp.pct from share_period_parts pp join share_periods sp on sp.id = pp.period_id
    where sp.starts_on = (now() at time zone 'Europe/Kyiv')::date and pp.profile_id = '00000000-0000-4000-8000-000000000001'$$,
  array[40::numeric],
  'a refused share change leaves the owner''s shares in place'
);

-- max edits profiles
select is_empty(
  $$update profiles set tax_pct = 9 where slug = 'vlad' returning 1$$,
  'a partner cannot change another partner''s tax'
);
select results_eq(
  $$update profiles set tax_pct = 9 where slug = 'max' returning tax_pct$$,
  array[9::numeric],
  'a partner changes his own tax'
);
select throws_ok(
  $$update profiles set slug = 'boss' where slug = 'max'$$,
  '42501', null,
  'a partner cannot rename his slug'
);

-- a signed-in stranger with no profile
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000ff';
select is_empty($$select * from farm_entries$$, 'a stranger sees no farm entries');

-- nobody signed in
set local role anon;
select throws_ok($$select * from deals$$, '42501', null, 'anon cannot read deals');

select * from finish();
rollback;
