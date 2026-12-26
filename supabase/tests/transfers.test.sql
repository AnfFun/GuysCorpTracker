-- File transfer rules. Runs against the local seed (supabase/seed.sql): vlad ...0001, max ...0002.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000ff', 'stranger@test.local');

select table_privs_are('public', 'transfers', 'authenticated', array['SELECT','INSERT','DELETE'], 'partners read, add and delete transfers');
select table_privs_are('public', 'transfers', 'anon', array[]::text[], 'anon has no privileges on transfers');
select is((select public from storage.buckets where id = 'transfers'), false, 'the bucket is private');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select results_eq(
  $$insert into transfers (body) values ('hello') returning created_by$$,
  array['00000000-0000-4000-8000-000000000001'::uuid],
  'a partner adds a text and is recorded as its author'
);
select throws_ok($$insert into transfers (body) values ('')$$, '23514', null, 'an empty text is refused');
select throws_ok($$insert into transfers (body, image_path) values ('a', 'a.png')$$, '23514', null, 'a row is a text or a screenshot, not both');
select lives_ok($$insert into transfers (file_path, file_name, file_size) values ('f1', 'звіт.zip', 10)$$, 'a partner adds a file with its name and size');
select throws_ok($$insert into transfers (file_path) values ('f2')$$, '23514', null, 'a file without a name and size is refused');
select throws_ok($$insert into transfers (body, file_name) values ('a', 'b.zip')$$, '23514', null, 'a text has no file name');
select throws_ok($$insert into transfers (image_path, file_path, file_name, file_size) values ('a.png', 'f3', 'b.zip', 1)$$, '23514', null, 'a row is a screenshot or a file, not both');
select throws_ok($$insert into transfers default values$$, '23514', null, 'an empty row is refused');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('transfers', 'a.png')$$, 'a partner adds a file');

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select results_eq($$select count(*) from transfers where body = 'hello'$$, array[1::bigint], 'another partner sees it');

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000ff';
select is_empty($$select 1 from transfers$$, 'a signed-in stranger sees no transfers');
select is_empty($$select 1 from storage.objects where bucket_id = 'transfers'$$, 'a stranger sees no files');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('transfers', 'b.png')$$, '42501', null, 'a stranger cannot add a file');

select * from finish();
rollback;
