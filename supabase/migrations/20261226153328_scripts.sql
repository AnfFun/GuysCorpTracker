-- Scripts: ready messages for the chat with a buyer. The partners edit them on the site.
-- In a body {Price} is a field to fill in before copying, and {Minutes=20} is a field with a starting value.

create table public.scripts (
  id uuid primary key default gen_random_uuid(),
  stage text not null check (stage in ('start', 'questions', 'deal', 'finish')),
  title text not null check (char_length(trim(title)) between 1 and 100),
  body text not null check (char_length(trim(body)) between 1 and 5000),
  position integer not null,
  created_by uuid default auth.uid() references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.scripts for each row execute function public.touch_row();

-- Same access as the other tables: nothing for anon, partners do everything.
revoke all on public.scripts from anon, public, authenticated;
grant select, insert, update, delete on public.scripts to authenticated;
alter table public.scripts enable row level security;
create policy "partners manage scripts" on public.scripts for all to authenticated
  using ((select public.is_partner())) with check ((select public.is_partner()));

insert into public.scripts (stage, position, title, body) values
  ('start', 1, $t$First questions$t$, $t$Hi! Thanks for writing. To plan your order, please tell me:
- your character's level
- how much gold you have on you
- whether you already have items listed on the AH

If you need to buy items first, I'll cover what you spend on them.$t$),
  ('start', 2, $t$Two ways to do it$t$, $t$There are two ways to do it:
1. Epic: you buy one epic BoE and relist it at the price I give you. It's faster, but you need enough gold to buy it.
2. Green items: you buy and relist several batches of cheap items. It takes longer, but you need little gold.

In both cases I buy everything from you and cover what you spend on the items. Which one suits you?$t$),
  ('start', 3, $t$Green items, step by step$t$, $t$Here's how it works:
1. I send you a batch: which items to buy on the AH and what price to relist them at.
2. You buy them, relist them and write me here. Then I send the next batch.
3. After the last batch I buy everything from you, one by one.

One item goes for up to {Max per item=35}g, so the number of batches depends on your order. What you spend on the items is covered, you get it back.$t$),
  ('start', 4, $t$Epic, step by step$t$, $t$Here's how it works:
1. I find an epic BoE at the market price, for example 150g.
2. You buy it and relist it at the price I give you, for example 650g.
3. I buy it from you: you get 500g plus the 150g you spent.

For a bigger order we can use several epics.$t$),
  ('start', 5, $t$Returning buyer$t$, $t$Hi, good to see you again! We can do it the same way as last time, or faster with an epic if you have enough gold on you. How much gold do you have now?$t$),
  ('questions', 1, $t$Gold on hand$t$, $t$How much gold do you have on you right now? I need it to know your budget for buying the items.$t$),
  ('questions', 2, $t$Too much for the level$t$, $t$Sorry, {They want}g is too much for level {Level}. The most I can do at this level is {Max}g. Would that work for you?$t$),
  ('questions', 3, $t$Price limit for blue items$t$, $t$For blue items I go up to {Max per item=35}g each, a higher price is risky. To reach your amount, we can add more items from the AH, and I'll cover what you spend on them. How much gold do you have on you?$t$),
  ('questions', 4, $t$AH cut$t$, $t$The AH takes 5% of every sale. I can cover it, so you get the full amount.$t$),
  ('questions', 5, $t$Is it safe?$t$, $t$I can't guarantee that you won't get any restrictions, nobody can. I think this method is the safest one: everything goes through the AH, with no direct trade between our accounts.$t$),
  ('deal', 1, $t$Order received$t$, $t$Thanks for the order! I'm looking for items now, give me a few minutes.$t$),
  ('deal', 2, $t$List what they already have$t$, $t$Please list your {Item} at {Each at}g each and write me when it's done. Then I'll tell you what to buy next and what price to relist it at.$t$),
  ('deal', 3, $t$Epic found$t$, $t$I found an epic: please buy {Item} for {Buy for}g and relist it at {Relist at}g. Is that okay for you? Write me when it's listed.$t$),
  ('deal', 4, $t$Waiting for a batch$t$, $t$Please write me when you've bought and relisted the items, and I'll go on.$t$),
  ('deal', 5, $t$Buying everything out$t$, $t$That's everything, thanks! Now I'm buying your items out one by one, it takes up to {Minutes=20} minutes. You don't have to wait, I'll write you when I'm done.$t$),
  ('finish', 1, $t$All bought$t$, $t$I've bought everything out. Please confirm the order when you're ready. Thanks for your patience, and have fun!$t$);
