# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Three partners in a small gold-farming project on the WoWForever private server: Влад (owner, 50% share), Макс (25%) and Богдан (25%). They open the site as often on a PC (next to the machines running the bots) as on a phone. On opening, each wants to see his own balance first: how much he is owed and how much he can withdraw. All three have equal rights to log farm snapshots, add sales and change settings; withdrawals are the exception: Макс and Богдан request them and Влад pays them out.

## Product Purpose

Replace the shared Google Sheet ("WoWForever Farm") with a private site only the three can access. It tracks how much gold the bots farm each day, records gold sales on the marketplaces (G2G and Eldorado), splits the money left after their fees by share, and keeps each partner's balance current as withdrawals are paid out. Success: nobody has to recompute shares by hand, and everyone trusts the numbers.

## Positioning

A platform, not just bookkeeping (user, re-roll steer): WoWForever is the first project, and the team may grow into other "biomes" (other games, servers or farming operations) that should plug into the same site.


A private ledger for exactly this operation: gold in WoW units (g/s/c) on one side, euros as they reach the marketplace accounts on the other, joined by the daily farm-minus-sales arithmetic the sheet already uses.

## Operating Context

- One bot per server and faction (now Альянс-ПВП-ЄВРОПА on VM Project_08122258, Альянс-ПВЕ-ЄВРОПА on Project_11120132), each running in a Hyper-V VM; more bots will be added.
- Farm tab: removed on 28.12.2026, Макс: not needed. Bots are added and archived in Settings; the entries stay in the database (`farm_entries`). What it was (15.12.2026): each entry per bot and day records gold per hour and hours run; gold earned ≈ gold per hour × hours. It also shows a rough euro estimate at the average recent price per 1g. The earlier snapshot model (gold in bags, total on sale, pending, AH cut) is no longer on the page.
- Sales happen on G2G and Eldorado in euros. Deal format (user comment on the artifact, 15.12.2026): which bot and where (shown as region-type-faction, e.g. EU-PVP-Alliance), how much gold the deal was for, the gold price per 1g, and the amount credited to the wallet on the site = gold × price. Влад enters deals by hand for now. New deal form (user comment, 15.12.2026): bot and where, gold in the deal, and the final amount after commission; the site computes no commission at all, the gold price is shown only as amount ÷ gold. Operations list income (each deal's final amount) and expenses; our profit (potential) = income − expenses, split 50/25/25. This replaces the earlier ×90% withdrawal step.
- Platforms (Макс, 31.12.2026): gold is sold on G2G and on Eldorado, both in euros; PlayerAuctions is not used for now. Every deal and every payout says which platform it is on. The site shows one total with each platform's balance under it, and the split is always of the total.
- Costs and investments (subscriptions, accounts, servers, G2G payout fees) come off the top before the 50/25/25 split; whoever paid from his own pocket is refunded on his balance (Влад, 15.12.2026).
- Each partner can set his own tax %; empty or 0 means no tax. The site shows what he keeps after tax (Влад, 15.12.2026).
- Payouts (Влад, 15.12.2026): Влад withdraws from each platform in batches and forwards each partner his part; partners do not request withdrawals (crypto or method-specific requests would cost extra G2G fees and slow processing). Влад records a payout batch: what each partner received, what he kept, and the G2G payout fee, which is booked as a shared cost. Balances drop by the amounts paid. Notifications stay on the site only.

- Assistant (Макс, 31.12.2026): a pulsing circle with a pirate on every page opens a chat, by text, screenshot or Ukrainian voice. It answers questions about the site's data with a table and a sentence or two, the whole table behind an eye button, and prepares deals, expenses, payouts, computer bookings, bots, shares and one's own name as cards; nothing is saved until a partner presses the button on a card. Payouts and shares are Влад's alone, as on the pages; anyone may ask what a payout would give. Once a week it speaks first, with a summary of the week that ended (Макс, 31.12.2026), and it carries messages from one partner to another: they join the other's chat, and a number on the circle says something is new. It has no access to Automatisation or passwords. Its character is a passive-aggressive pirate capitalist, only in the words of the chat: cards, buttons and errors stay plain. It runs on Макс's monthly Claude API credits.

## Capabilities and Constraints

- Current stage: a clickable front-end prototype with test data, no backend, no persistence; a single self-contained HTML page published as a claude.ai artifact.
- G2G seller fee on sales is 9.99% at the team's current Normal rank (user, 15.12.2026; G2G Seller Ranking article), but the site does not calculate it: amounts are entered after the fee.
- G2G pays out only to an account in the G2G profile owner's name, which is why withdrawals go through Влад.
- Влад enters sales by hand as the amount that arrived on the platform's account; the site does not reconstruct the gross sale price.
- Whether G2G offers a seller API or order export is undecided; manual sale entry is the fallback.
- English UI (user request, 15.12.2026); the balance view is called Wallet. Bot names are shown in English (Alliance-PvP-Europe, Alliance-PvE-Europe).

## Brand Commitments

- Name: WoWForever Farm (the sheet's name).
- Colour direction pinned by the user: red and black, with soft contrast that does not strain the eyes.

## Evidence on Hand

- Latest real snapshot from the sheet (14.12.2026): ПВП bags 1380.1783, on sale 140.9, pending 8.2399; ПВЕ bags 38.6728, on sale 25.0872, pending 0.
- Everything else (history, sales, prices, withdrawals) is synthetic test data and must stay labelled as such. No real sale prices, order numbers or balances exist yet.

## Product Principles

1. Your own money first: balance and what you can withdraw are never more than a glance away.
2. Show the arithmetic: every euro figure can be traced back through fees and shares.
3. Same tool for all three: no hidden admin paths in the prototype. The assistant can do only what the person asking could do on the page.
4. Gold speaks WoW: amounts read as g/s/c, not as decimals.
