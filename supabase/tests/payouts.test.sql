-- Payouts: only the owner records them. A payout returns the subscriptions and services waiting by itself,
-- and the Other expenses Vlad picks. There is no withdrawal fee.
-- Runs against the local seed (supabase/seed.sql): vlad ...0001 (owner), max ...0002, bogdan ...0003.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Only this test's expenses, so local data can't join a payout by date.
delete from public.expenses;
insert into public.expenses (id, date, amount_eur, kind, note, paid_by) values
  ('00000000-0000-4000-8000-0000000000e1', '2026-12-12', 20, 'sub', 'Bot subscription', '00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-0000000000e2', '2026-12-14', 10, 'other', 'VPN', '00000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-0000000000e3', '2026-12-20', 7, 'services', 'Hosting', '00000000-0000-4000-8000-000000000003');

select table_privs_are('public', 'payouts', 'authenticated', array['SELECT'], 'partners can only read payouts directly');
select hasnt_column('public', 'payouts', 'fee_pct', 'payouts have no withdrawal fee');

-- max, a partner who is not the owner
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';

select throws_ok(
  $$select save_payout(null, '2026-12-17', 300, '', array[]::uuid[])$$,
  '42501', 'Only the owner can record payouts',
  'only the owner can record a payout'
);
select throws_ok(
  $$select delete_payout('00000000-0000-4000-8000-0000000000f1')$$,
  '42501', null,
  'only the owner can delete a payout'
);
select throws_ok(
  $$insert into payouts (date, amount_eur) values ('2026-12-17', 1)$$,
  '42501', null,
  'payouts cannot be written directly'
);
select throws_ok(
  $$update expenses set payout_id = null where id = '00000000-0000-4000-8000-0000000000e1'$$,
  '42501', null,
  'a partner cannot set payout_id directly'
);
select throws_ok(
  $$insert into expenses (date, amount_eur, kind, note) values ('2026-12-17', 1, 'sub', 'x')$$,
  '23502', null,
  'an expense must say who paid'
);
select throws_ok(
  $$insert into expenses (date, amount_eur, kind, note, paid_by) values ('2026-12-17', 1, 'inv', 'x', '00000000-0000-4000-8000-000000000002')$$,
  '23514', null,
  'Investment is no longer an expense type'
);
select lives_ok(
  $$insert into expenses (id, date, amount_eur, kind, note, paid_by) values
    ('00000000-0000-4000-8000-0000000000e4', '2026-12-21', 5, 'services', 'Server', '00000000-0000-4000-8000-000000000002')$$,
  'Services is an expense type'
);

-- vlad, the owner
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';

select throws_ok(
  $$select save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', array['00000000-0000-4000-8000-0000000000e1']::uuid[])$$,
  'P0001', 'Subscriptions and services are returned automatically',
  'a subscription cannot be picked by hand'
);
select results_eq(
  $$select save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', array[]::uuid[])$$,
  array['00000000-0000-4000-8000-0000000000f1'::uuid],
  'the owner records a payout with a known id'
);
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(payout_id::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:-,e3:-,e4:-'],
  'the payout returns the subscription dated before it by itself, and nothing dated after it'
);
select lives_ok(
  $$select save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', array['00000000-0000-4000-8000-0000000000e2']::uuid[])$$,
  'editing a payout can add an Other expense'
);
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(payout_id::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:f1,e3:-,e4:-'],
  'the edited payout keeps its subscription and returns the picked Other'
);
select throws_ok(
  $$select save_payout(null, '2026-12-17', 50, '', array['00000000-0000-4000-8000-0000000000e2']::uuid[])$$,
  'P0001', 'An expense you picked is already returned in another payout',
  'an expense cannot be returned twice'
);
select is_empty(
  $$update expenses set amount_eur = 1 where id = '00000000-0000-4000-8000-0000000000e1' returning 1$$,
  'a returned expense cannot be edited'
);
select is_empty(
  $$delete from expenses where id = '00000000-0000-4000-8000-0000000000e1' returning 1$$,
  'a returned expense cannot be deleted'
);

-- Max enters a subscription after the payout was recorded, dated before it.
insert into public.expenses (id, date, amount_eur, kind, note, paid_by) values
  ('00000000-0000-4000-8000-0000000000e5', '2026-12-16', 6, 'sub', 'WoW Sub', '00000000-0000-4000-8000-000000000002');
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December, note fixed', array['00000000-0000-4000-8000-0000000000e2']::uuid[]);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(payout_id::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:f1,e3:-,e4:-,e5:-'],
  'editing a payout keeps what it returned and takes no subscription entered after it'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', array[]::uuid[]);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(payout_id::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:-,e3:-,e4:-,e5:-'],
  'an Other dropped from a payout waits again, the subscription stays'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', array['00000000-0000-4000-8000-0000000000e2']::uuid[]);
end $$;

select results_eq(
  $$select (d->>'expense_ids') || ' ' || (d->>'shared_ids') from (select delete_payout('00000000-0000-4000-8000-0000000000f1') d) x$$,
  array['["00000000-0000-4000-8000-0000000000e2"] ["00000000-0000-4000-8000-0000000000e1"]'],
  'deleting a payout hands back its Other expenses and its subscriptions apart, for undo'
);
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(payout_id::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:-,e2:-,e3:-,e4:-,e5:-'],
  'deleting a payout frees its expenses'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', array['00000000-0000-4000-8000-0000000000e2']::uuid[], array['00000000-0000-4000-8000-0000000000e1']::uuid[]);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(payout_id::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:f1,e3:-,e4:-,e5:-'],
  'undo brings back exactly the same expenses, not the subscription entered since'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-11', 300, 'December', array['00000000-0000-4000-8000-0000000000e2']::uuid[]);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(payout_id::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:-,e2:f1,e3:-,e4:-,e5:-'],
  'moving a payout before a subscription lets the subscription wait for the next payout'
);
do $$ begin
  perform public.save_payout(null, '2026-12-17', 50, 'Next', array[]::uuid[]);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || case when payout_id is null then '-' when payout_id = '00000000-0000-4000-8000-0000000000f1' then 'f1' else 'new' end, ',' order by id) from expenses$$,
  array['e1:new,e2:f1,e3:-,e4:-,e5:new'],
  'the next new payout returns the subscriptions waiting up to its date'
);
select throws_ok(
  $$select save_payout(null, '2026-12-25', 50, '', array[]::uuid[], array['00000000-0000-4000-8000-0000000000e2']::uuid[])$$,
  'P0001', 'Only subscriptions and services are brought back with a payout that way',
  'only shared costs can be handed to a payout to bring back'
);

select throws_ok(
  $$select save_payout(null, '2026-12-25', 3, '', array[]::uuid[])$$,
  'P0001', 'The expenses returned add up to more than the payout',
  'a payout smaller than the subscriptions and services waiting is refused'
);

-- nobody signed in
set local role anon;
select throws_ok($$select * from payouts$$, '42501', null, 'anon cannot read payouts');

select * from finish();
rollback;
