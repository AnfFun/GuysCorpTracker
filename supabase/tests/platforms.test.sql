-- Platforms: every deal and every payout says which marketplace its money is on, G2G unless said otherwise.
-- Runs against the local seed (supabase/seed.sql): vlad ...0001 (owner).
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- vlad, the owner
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';

insert into deals (id, bot_id, occurred_at, gold_qty, amount_eur) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000b1', '2026-12-17T10:00:00Z', 100, 11);
select is((select platform from deals where id = '00000000-0000-4000-8000-0000000000d1'), 'g2g', 'a deal is on G2G unless it says otherwise');
select lives_ok(
  $$insert into deals (id, bot_id, occurred_at, gold_qty, amount_eur, platform) values
    ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000b1', '2026-12-17T10:00:00Z', 100, 11, 'eldorado')$$,
  'a deal can be on Eldorado'
);
select is((select platform from deals where id = '00000000-0000-4000-8000-0000000000d2'), 'eldorado', 'and stays there');
select throws_ok(
  $$update deals set platform = 'playerauctions' where id = '00000000-0000-4000-8000-0000000000d1'$$,
  '23514', null, 'a deal cannot be on a platform the site does not know'
);
select throws_ok(
  $$update deals set platform = null where id = '00000000-0000-4000-8000-0000000000d1'$$,
  '23502', null, 'a deal cannot lose its platform'
);

-- Amounts are far above anything waiting to be returned in the local data.
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f1', '2000-01-01', 300, '', '[]'::jsonb);
  perform public.save_payout('00000000-0000-4000-8000-0000000000f2', '2000-01-01', 300, '', '[]'::jsonb, p_platform => 'eldorado');
end $$;
select is((select platform from payouts where id = '00000000-0000-4000-8000-0000000000f1'), 'g2g', 'a new payout is from G2G unless it says otherwise');
select is((select platform from payouts where id = '00000000-0000-4000-8000-0000000000f2'), 'eldorado', 'a payout can be from Eldorado');
select throws_ok(
  $$select save_payout(null, '2000-01-01', 300, '', '[]'::jsonb, p_platform => 'playerauctions')$$,
  '23514', null, 'a payout cannot be from a platform the site does not know'
);

-- A tab with the site from before platforms saves without one.
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f2', '2000-01-01', 310, '', '[]'::jsonb);
end $$;
select results_eq(
  $$select platform, amount_eur from payouts where id = '00000000-0000-4000-8000-0000000000f2'$$,
  $$values ('eldorado'::text, 310::numeric(12,2))$$,
  'editing a payout without a platform keeps the one it has'
);
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f2', '2000-01-01', 310, '', '[]'::jsonb, p_platform => 'g2g');
end $$;
select is((select platform from payouts where id = '00000000-0000-4000-8000-0000000000f2'), 'g2g', 'editing can move a payout to another platform');
do $$ begin
  perform public.save_payout('00000000-0000-4000-8000-0000000000f2', '2000-01-01', 310, '', '[]'::jsonb, p_platform => 'eldorado');
end $$;
select is((select delete_payout('00000000-0000-4000-8000-0000000000f2')->>'platform'), 'eldorado', 'deleting a payout hands back its platform, for undo');

reset role;
select function_privs_are('public', 'save_payout', array['uuid', 'date', 'numeric', 'text', 'jsonb', 'uuid[]', 'text'], 'anon', array[]::text[], 'nobody signed out can call save_payout');
select is((select count(*)::int from pg_proc where proname = 'save_payout' and pronamespace = 'public'::regnamespace), 1, 'there is one save_payout');

select * from finish();
rollback;
