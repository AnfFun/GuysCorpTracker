-- Bookings of the shared computer. Runs against the local seed (supabase/seed.sql):
-- users vlad ...0001, max ...0002. The dates are in 2040 so they never meet local test data.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000ff', 'stranger@test.local');

select table_privs_are('public', 'pc_bookings', 'authenticated', array['SELECT','INSERT','UPDATE','DELETE'], 'partners get exactly CRUD on bookings');
select table_privs_are('public', 'pc_bookings', 'anon', array[]::text[], 'anon has no privileges on bookings');

-- vlad
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';

select results_eq(
  $$insert into pc_bookings (starts_at, ends_at) values ('2040-01-02 18:00+02', '2040-01-02 22:00+02') returning profile_id$$,
  array['00000000-0000-4000-8000-000000000001'::uuid],
  'a partner books the computer and is recorded as the one who booked'
);

-- max
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';

select results_eq(
  $$select count(*) from pc_bookings where starts_at = '2040-01-02 18:00+02'$$,
  array[1::bigint],
  'a partner sees the others'' bookings'
);
select throws_ok(
  $$insert into pc_bookings (starts_at, ends_at) values ('2040-01-02 21:30+02', '2040-01-02 23:00+02')$$,
  '23P01', null,
  'a booking that overlaps another is refused'
);
select throws_ok(
  $$insert into pc_bookings (starts_at, ends_at) values ('2040-01-02 19:00+02', '2040-01-02 20:00+02')$$,
  '23P01', null,
  'a booking inside another is refused'
);
select lives_ok(
  $$insert into pc_bookings (starts_at, ends_at) values ('2040-01-02 22:00+02', '2040-01-03 02:00+02')$$,
  'a booking can start when another ends, and run past midnight'
);
select throws_ok(
  $$insert into pc_bookings (profile_id, starts_at, ends_at) values ('00000000-0000-4000-8000-000000000001', '2040-01-05 10:00+02', '2040-01-05 12:00+02')$$,
  '42501', null,
  'a partner cannot book in another partner''s name'
);
select is_empty(
  $$update pc_bookings set ends_at = '2040-01-02 19:00+02' where profile_id = '00000000-0000-4000-8000-000000000001' and starts_at = '2040-01-02 18:00+02' returning 1$$,
  'a partner cannot change another partner''s booking'
);
select is_empty(
  $$delete from pc_bookings where profile_id = '00000000-0000-4000-8000-000000000001' and starts_at = '2040-01-02 18:00+02' returning 1$$,
  'a partner cannot delete another partner''s booking'
);
select throws_ok(
  $$insert into pc_bookings (starts_at, ends_at) values ('2040-01-06 10:10+02', '2040-01-06 12:00+02')$$,
  '23514', null,
  'a time off the half-hour step is refused'
);
select throws_ok(
  $$insert into pc_bookings (starts_at, ends_at) values ('2040-01-06 10:00+02', '2040-01-06 10:00+02')$$,
  '23514', null,
  'an empty booking is refused'
);
select throws_ok(
  $$insert into pc_bookings (starts_at, ends_at) values ('2040-01-06 10:00+02', '2040-01-07 10:30+02')$$,
  '23514', null,
  'more than 24 hours is refused'
);
select lives_ok(
  $$delete from pc_bookings where starts_at = '2040-01-02 22:00+02'$$,
  'a partner deletes his own booking'
);

-- a signed-in stranger with no profile
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000ff';
select is_empty($$select * from pc_bookings$$, 'a stranger sees no bookings');
select throws_ok(
  $$insert into pc_bookings (starts_at, ends_at) values ('2040-01-08 10:00+02', '2040-01-08 12:00+02')$$,
  '42501', null,
  'a stranger cannot book'
);

select * from finish();
rollback;
