-- Scripts. Partner ids come from the local seed (supabase/seed.sql): vlad ...0001, max ...0002.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000ff', 'stranger@test.local');
select table_privs_are('public', 'scripts', 'anon', array[]::text[], 'anon has no privileges on scripts');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select lives_ok($$insert into scripts (stage, title, body, position) values ('start', 'T', 'hello', 99)$$, 'a partner adds a script');
select throws_ok($$insert into scripts (stage, title, body, position) values ('later', 'T', 'b', 1)$$, '23514', null, 'an unknown stage is refused');
select throws_ok($$insert into scripts (stage, title, body, position) values ('start', ' ', 'b', 1)$$, '23514', null, 'an empty title is refused');

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select results_eq(
  $$update scripts set body = 'hi' where position = 99 returning updated_by$$,
  array['00000000-0000-4000-8000-000000000002'::uuid],
  'another partner edits it and is recorded'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000ff';
select is_empty($$select 1 from scripts$$, 'a signed-in stranger sees no scripts');
select throws_ok($$insert into scripts (stage, title, body, position) values ('start', 'T', 'b', 1)$$, '42501', null, 'a stranger cannot add one');

select * from finish();
rollback;
