-- Payouts: only the owner records them; a payout marks the expenses it returned.
-- Runs against the local seed (supabase/seed.sql): vlad ...0001 (owner), max ...0002, bogdan ...0003.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into public.expenses (id, date, amount_eur, kind, note, paid_by) values
  ('00000000-0000-4000-8000-0000000000e1', '2026-12-12', 20, 'sub', 'Bot subscription', '00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-0000000000e2', '2026-12-14', 10, 'other', 'VPN', '00000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-0000000000e3', '2026-12-15', 6.11, 'other', 'Half-cent check', '00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-0000000000e4', '2026-12-15', 6.10, 'other', 'Half-cent check', '00000000-0000-4000-8000-000000000002');

select table_privs_are('public', 'payouts', 'authenticated', array['SELECT'], 'partners can only read payouts directly');

-- max, a partner who is not the owner
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';

select throws_ok(
  $$select save_payout(null, '2026-12-17', 300, '', array['00000000-0000-4000-8000-0000000000e1']::uuid[])$$,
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

-- vlad, the owner
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';

select results_eq(
  $$select save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December', array['00000000-0000-4000-8000-0000000000e1']::uuid[])$$,
  array['00000000-0000-4000-8000-0000000000f1'::uuid],
  'the owner records a payout with a known id'
);
select results_eq(
  $$select string_agg(id::text || ':' || coalesce(payout_id::text, '-'), ',' order by id) from expenses
    where id in ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000e2')$$,
  array['00000000-0000-4000-8000-0000000000e1:00000000-0000-4000-8000-0000000000f1,00000000-0000-4000-8000-0000000000e2:-'],
  'the picked expense is marked returned'
);
select throws_ok(
  $$select save_payout(null, '2026-12-17', 50, '', array['00000000-0000-4000-8000-0000000000e1']::uuid[])$$,
  'P0001', 'An expense you picked is already returned in another payout',
  'an expense cannot be returned twice'
);
select throws_ok(
  $$select save_payout(null, '2026-12-17', 5, '', array['00000000-0000-4000-8000-0000000000e2']::uuid[])$$,
  'P0001', 'The expenses you picked add up to more than the payout',
  'the returned expenses cannot exceed the payout'
);
select is_empty(
  $$update expenses set amount_eur = 1 where id = '00000000-0000-4000-8000-0000000000e1' returning 1$$,
  'a returned expense cannot be edited'
);
select is_empty(
  $$delete from expenses where id = '00000000-0000-4000-8000-0000000000e1' returning 1$$,
  'a returned expense cannot be deleted'
);
select lives_ok(
  $$select save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December',
    array['00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000e2']::uuid[])$$,
  'editing a payout can keep its own expenses and add more'
);
select results_eq(
  $$select string_agg(id::text || ':' || coalesce(payout_id::text, '-'), ',' order by id) from expenses
    where id in ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000e2')$$,
  array['00000000-0000-4000-8000-0000000000e1:00000000-0000-4000-8000-0000000000f1,00000000-0000-4000-8000-0000000000e2:00000000-0000-4000-8000-0000000000f1'],
  'both expenses are returned by the edited payout'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2026-12-17', 300, 'December',
    array['00000000-0000-4000-8000-0000000000e2']::uuid[]);
end $$;
select results_eq(
  $$select string_agg(id::text || ':' || coalesce(payout_id::text, '-'), ',' order by id) from expenses
    where id in ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000e2')$$,
  array['00000000-0000-4000-8000-0000000000e1:-,00000000-0000-4000-8000-0000000000e2:00000000-0000-4000-8000-0000000000f1'],
  'an expense dropped from a payout is waiting again'
);
select results_eq(
  $$select (delete_payout('00000000-0000-4000-8000-0000000000f1'))->>'amount_eur'$$,
  array['300.00'],
  'deleting a payout returns it for undo'
);
select results_eq(
  $$select string_agg(id::text || ':' || coalesce(payout_id::text, '-'), ',' order by id) from expenses
    where id in ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000e2')$$,
  array['00000000-0000-4000-8000-0000000000e1:-,00000000-0000-4000-8000-0000000000e2:-'],
  'deleting a payout frees its expenses'
);

-- the G2G withdrawal fee: what reached Vlad is the amount minus percentage and fixed fee
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f2', '2026-12-17', 300, '', '{}'::uuid[], 2.99, 2.99);
end $$;
select results_eq(
  $$select fee_pct::text || '/' || fee_fixed_eur::text from payouts where id = '00000000-0000-4000-8000-0000000000f2'$$,
  array['2.99/2.99'],
  'a payout keeps the fee it was withdrawn with'
);
select throws_ok(
  $$select save_payout(null, '2026-12-17', 20, '', array['00000000-0000-4000-8000-0000000000e1']::uuid[], 10, 0)$$,
  'P0001', 'The expenses you picked add up to more than the payout',
  'returned expenses must fit in what is left after the fee'
);
select throws_ok(
  $$select save_payout(null, '2026-12-17', 3, '', '{}'::uuid[], 0, 3)$$,
  'P0001', 'The fee takes the whole payout',
  'a fee that eats the whole payout is refused'
);

-- a half cent of fee rounds up, as on the site: 6.25 at 2.32% is a 0.145 fee → 0.15, so 6.10 reached Vlad
select throws_ok(
  $$select save_payout(null, '2026-12-17', 6.25, '', array['00000000-0000-4000-8000-0000000000e3']::uuid[], 2.32, null)$$,
  'P0001', 'The expenses you picked add up to more than the payout',
  'after a half-cent fee rounded up, 6.11 does not fit in the 6.10 received'
);
select lives_ok(
  $$select save_payout(null, '2026-12-17', 6.25, '', array['00000000-0000-4000-8000-0000000000e4']::uuid[], 2.32, null)$$,
  'after a half-cent fee rounded up, 6.10 fits exactly'
);

-- nobody signed in
set local role anon;
select throws_ok($$select * from payouts$$, '42501', null, 'anon cannot read payouts');

select * from finish();
rollback;
