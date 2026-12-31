-- Messages from one partner to another. Runs against the local seed: vlad ...0001, max ...0002, bogdan ...0003.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000ff', 'stranger@test.local');

select table_privs_are('public', 'partner_notes', 'anon', array[]::text[], 'anon has no privileges on messages');
select table_privs_are('public', 'partner_notes', 'authenticated', array['SELECT','DELETE'], 'partners read and delete; the rest goes by column');
select column_privs_are('public', 'partner_notes', 'body', 'authenticated', array['SELECT','INSERT'], 'a message is written once and never changed');
select column_privs_are('public', 'partner_notes', 'from_id', 'authenticated', array['SELECT'], 'nobody says who a message is from');
select column_privs_are('public', 'partner_notes', 'read_at', 'authenticated', array['SELECT','UPDATE'], 'only the reading is changed later');

-- max
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';

select results_eq(
  $$insert into partner_notes (to_id, body) values ('00000000-0000-4000-8000-000000000003', 'pgtap one') returning from_id, read_at$$,
  $$values ('00000000-0000-4000-8000-000000000002'::uuid, null::timestamptz)$$,
  'a message is from the one who writes it, and unread'
);
select lives_ok($$insert into partner_notes (to_id, body) values ('00000000-0000-4000-8000-000000000003', 'pgtap two'), ('00000000-0000-4000-8000-000000000001', 'pgtap two')$$, 'one message can go to both');
select throws_ok($$insert into partner_notes (to_id, body) values ('00000000-0000-4000-8000-000000000002', 'pgtap me')$$, '23514', null, 'not to oneself');
select throws_ok($$insert into partner_notes (to_id, body) values ('00000000-0000-4000-8000-000000000003', '   ')$$, '23514', null, 'not an empty one');
select throws_ok($$insert into partner_notes (to_id, body) values ('00000000-0000-4000-8000-000000000003', repeat('x', 2001))$$, '23514', null, 'not a very long one');
select is_empty($$update partner_notes set read_at = now() where body = 'pgtap one' returning 1$$, 'the sender cannot mark it read');

-- vlad
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select is_empty($$select 1 from partner_notes where body = 'pgtap one'$$, 'a third partner does not see it');

-- bogdan
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
select isnt_empty($$update partner_notes set read_at = now() where body = 'pgtap one' returning 1$$, 'the one it is for marks it read');
select is_empty($$delete from partner_notes where body = 'pgtap one' returning 1$$, 'and cannot delete it');

-- max
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select is_empty($$delete from partner_notes where body = 'pgtap one' returning 1$$, 'a message that was read cannot be taken back');
select isnt_empty($$delete from partner_notes where body = 'pgtap two' returning 1$$, 'one that was not can');

-- a signed-in stranger
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000ff';
select throws_ok($$insert into partner_notes (to_id, body) values ('00000000-0000-4000-8000-000000000003', 'pgtap')$$, null, null, 'someone who is not a partner cannot write');

select * from finish();
rollback;
