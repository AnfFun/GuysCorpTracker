-- Payouts: only the owner records them. A payout returns the subscriptions and services waiting by itself,
-- and the Other expenses Vlad picks. There is no withdrawal fee.
-- Runs against the local seed (supabase/seed.sql): vlad ...0001 (owner), max ...0002, bogdan ...0003.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- Only this test's expenses, so local data can't join a payout by date.
-- An expense shows the payout that returned it: payout_id for a subscription or service, payout_returns for Other.
delete from public.payout_returns;
delete from public.expenses;
insert into public.expenses (id, date, amount_eur, kind, note, paid_by) values
  ('00000000-0000-4000-8000-0000000000e1', '2026-12-12', 20, 'sub', 'Bot subscription', '00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-0000000000e2', '2026-12-14', 10, 'other', 'VPN', '00000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-0000000000e3', '2026-12-20', 7, 'services', 'Hosting', '00000000-0000-4000-8000-000000000003');

select table_privs_are('public', 'payouts', 'authenticated', array['SELECT'], 'partners can only read payouts directly');
select table_privs_are('public', 'payout_returns', 'authenticated', array['SELECT'], 'partners can only read payout returns directly');
select hasnt_column('public', 'payouts', 'fee_pct', 'payouts have no withdrawal fee');

-- max, a partner who is not the owner
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';

select throws_ok(
  $$select save_payout(null, '2026-12-17', 300, '', '[]'::jsonb)$$,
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
  $$select save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', '[{"expense_id": "00000000-0000-4000-8000-0000000000e1", "amount_eur": 20}]'::jsonb)$$,
  'P0001', 'Subscriptions and services are returned automatically',
  'a subscription cannot be picked by hand'
);
select results_eq(
  $$select save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', '[]'::jsonb)$$,
  array['00000000-0000-4000-8000-0000000000f1'::uuid],
  'the owner records a payout with a known id'
);
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(coalesce(payout_id, (select r.payout_id from payout_returns r where r.expense_id = expenses.id order by r.payout_id limit 1))::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:-,e3:-,e4:-'],
  'the payout returns the subscription dated before it by itself, and nothing dated after it'
);
select lives_ok(
  $$select save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', '[{"expense_id": "00000000-0000-4000-8000-0000000000e2", "amount_eur": 10}]'::jsonb)$$,
  'editing a payout can add an Other expense'
);
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(coalesce(payout_id, (select r.payout_id from payout_returns r where r.expense_id = expenses.id order by r.payout_id limit 1))::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:f1,e3:-,e4:-'],
  'the edited payout keeps its subscription and returns the picked Other'
);
select throws_ok(
  $$select save_payout(null, '2026-12-17', 50, '', '[{"expense_id": "00000000-0000-4000-8000-0000000000e2", "amount_eur": 10}]'::jsonb)$$,
  'P0001', 'That is more than is left to return of an expense',
  'an expense returned in full cannot be returned again'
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
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December, note fixed', '[{"expense_id": "00000000-0000-4000-8000-0000000000e2", "amount_eur": 10}]'::jsonb);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(coalesce(payout_id, (select r.payout_id from payout_returns r where r.expense_id = expenses.id order by r.payout_id limit 1))::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:f1,e3:-,e4:-,e5:-'],
  'editing a payout keeps what it returned and takes no subscription entered after it'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', '[]'::jsonb);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(coalesce(payout_id, (select r.payout_id from payout_returns r where r.expense_id = expenses.id order by r.payout_id limit 1))::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:-,e3:-,e4:-,e5:-'],
  'an Other dropped from a payout waits again, the subscription stays'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', '[{"expense_id": "00000000-0000-4000-8000-0000000000e2", "amount_eur": 10}]'::jsonb);
end $$;

select results_eq(
  $$select right(d->'returns'->0->>'expense_id', 2) || ':' || (d->'returns'->0->>'amount_eur') || ' ' || (d->>'shared_ids')
    from (select delete_payout('00000000-0000-4000-8000-0000000000f1') d) x$$,
  array['e2:10.00 ["00000000-0000-4000-8000-0000000000e1"]'],
  'deleting a payout hands back its Other expenses and its subscriptions apart, for undo'
);
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(coalesce(payout_id, (select r.payout_id from payout_returns r where r.expense_id = expenses.id order by r.payout_id limit 1))::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:-,e2:-,e3:-,e4:-,e5:-'],
  'deleting a payout frees its expenses'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', '[{"expense_id": "00000000-0000-4000-8000-0000000000e2", "amount_eur": 10}]'::jsonb, array['00000000-0000-4000-8000-0000000000e1']::uuid[]);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(coalesce(payout_id, (select r.payout_id from payout_returns r where r.expense_id = expenses.id order by r.payout_id limit 1))::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:f1,e2:f1,e3:-,e4:-,e5:-'],
  'undo brings back exactly the same expenses, not the subscription entered since'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-11', 300, 'December', '[{"expense_id": "00000000-0000-4000-8000-0000000000e2", "amount_eur": 10}]'::jsonb);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || coalesce(right(coalesce(payout_id, (select r.payout_id from payout_returns r where r.expense_id = expenses.id order by r.payout_id limit 1))::text, 2), '-'), ',' order by id) from expenses$$,
  array['e1:-,e2:f1,e3:-,e4:-,e5:-'],
  'moving a payout before a subscription lets the subscription wait for the next payout'
);
do $$ begin
  perform public.save_payout(null, '2026-12-17', 50, 'Next', '[]'::jsonb);
end $$;
select results_eq(
  $$select string_agg(right(id::text, 2) || ':' || case when coalesce(payout_id, (select r.payout_id from payout_returns r where r.expense_id = expenses.id order by r.payout_id limit 1)) is null then '-' when coalesce(payout_id, (select r.payout_id from payout_returns r where r.expense_id = expenses.id order by r.payout_id limit 1)) = '00000000-0000-4000-8000-0000000000f1' then 'f1' else 'new' end, ',' order by id) from expenses$$,
  array['e1:new,e2:f1,e3:-,e4:-,e5:new'],
  'the next new payout returns the subscriptions waiting up to its date'
);
select throws_ok(
  $$select save_payout(null, '2026-12-25', 50, '', '[]'::jsonb, array['00000000-0000-4000-8000-0000000000e2']::uuid[])$$,
  'P0001', 'Only subscriptions and services are brought back with a payout that way',
  'only shared costs can be handed to a payout to bring back'
);

-- A computer for €1000, Other, paid by Vlad: returned in parts. Dated before the services waiting (20 and 21 Dec),
-- so these payouts leave them for the check after.
insert into public.expenses (id, date, amount_eur, kind, note, paid_by) values
  ('00000000-0000-4000-8000-0000000000e6', '2026-12-10', 1000, 'other', 'Computer', '00000000-0000-4000-8000-000000000001');
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f2', '2026-12-19', 300, 'Part', '[{"expense_id": "00000000-0000-4000-8000-0000000000e6", "amount_eur": 200}]'::jsonb);
end $$;
select results_eq(
  $$select amount_eur::text from payout_returns where payout_id = '00000000-0000-4000-8000-0000000000f2' and expense_id = '00000000-0000-4000-8000-0000000000e6'$$,
  array['200.00'],
  'a payout can return part of an Other expense'
);
select is_empty(
  $$update expenses set amount_eur = 1 where id = '00000000-0000-4000-8000-0000000000e6' returning 1$$,
  'a partly returned expense cannot be edited'
);
select is_empty(
  $$delete from expenses where id = '00000000-0000-4000-8000-0000000000e6' returning 1$$,
  'a partly returned expense cannot be deleted'
);
select lives_ok(
  $$select save_payout('00000000-0000-4000-8000-0000000000f2', '2026-12-19', 400, 'Part', '[{"expense_id": "00000000-0000-4000-8000-0000000000e6", "amount_eur": 300}]'::jsonb)$$,
  'editing a payout can change how much it returns, its own part not counted as returned'
);
select lives_ok(
  $$select save_payout(null, '2026-12-19', 1000, 'Rest', '[{"expense_id": "00000000-0000-4000-8000-0000000000e6", "amount_eur": 700}]'::jsonb)$$,
  'a later payout returns the rest'
);
select throws_ok(
  $$select save_payout(null, '2026-12-19', 100, '', '[{"expense_id": "00000000-0000-4000-8000-0000000000e6", "amount_eur": 1}]'::jsonb)$$,
  'P0001', 'That is more than is left to return of an expense',
  'nothing more can be returned once all of it is'
);
do $$
declare d jsonb;
begin
  d := public.delete_payout('00000000-0000-4000-8000-0000000000f2');
  perform public.save_payout('00000000-0000-4000-8000-0000000000f2', '2026-12-19', 400, 'Part', d->'returns',
    array(select jsonb_array_elements_text(d->'shared_ids'))::uuid[]);
end $$;
select results_eq(
  $$select sum(amount_eur)::text from payout_returns where expense_id = '00000000-0000-4000-8000-0000000000e6'$$,
  array['1000.00'],
  'undo brings back the part a deleted payout returned'
);

select throws_ok(
  $$select save_payout(null, '2026-12-25', 3, '', '[]'::jsonb)$$,
  'P0001', 'The expenses returned add up to more than the payout',
  'a payout smaller than the subscriptions and services waiting is refused'
);

-- nobody signed in
set local role anon;
select throws_ok($$select * from payouts$$, '42501', null, 'anon cannot read payouts');

select * from finish();
rollback;
