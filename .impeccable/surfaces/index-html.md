---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Surface brief: index.html (WoWForever Farm prototype)

Scope: the whole single-page prototype (Каса, Фарм голди, Угоди G2G, login, dialogs). Visitor mode: Operate.
Audience and job: the three partners check their own balance first, log daily bot snapshots, review G2G sales and the 50/25/25 split, record withdrawals. PC and phone equally.
Constraints: Ukrainian UI; synthetic test data labelled once; single self-contained HTML published as a claude.ai artifact; no persistence; platform must grow to new projects ("biomes").
Memorable moment: the red line that carries money from the bots through the G2G interchange to your terminal, and the train that runs it on sync.
Unresolved: real G2G and withdrawal fee rates; whether G2G exposes an API.

## Direction contract

THESIS: Gold and money move like a metro network: each project is a line, each bot a station, G2G the interchange, and the line branches to the three partners' terminals. It refuses the KPI-tile admin dashboard with a sidebar of icons.

OWN-WORLD: Enamel-black ground #131215 with one panel layer, porcelain ink softened to #e2ddd7, a single scarlet #d63c47 that is always the active route, bone as the second line ink, amber only for service alerts. Fira Sans Condensed caps for station labels and figures, Fira Sans for body with tabular numerals, 1px enamel frames, 14px radii, filled station dots, ringed interchanges, lines bending only at 45° and 90°.

STORY: A partner opens the site, sees his own balance at the end of the red line and the route the money took (sale, G2G fee, team, his share), logs today's farm or a withdrawal, and trusts the arithmetic.

FIRST VIEWPORT: Desktop: left rail is the network (lines/biomes, the vertical station nav Каса/Фарм/Угоди, G2G sync status, Kyiv clock). Main: own balance as an ~88px condensed figure with ВИВЕСТИ (scarlet) and РУХ КОШТІВ (outline) on the left; right ~55%: SVG network where two bot stations merge into the G2G interchange and branch to Влад/Макс/Богдан terminals with balances, own branch bright, others dimmed. Below: Надходження (departures board), Сповіщення (service alerts), the arithmetic as a route strip. Mobile: balance first, network under it, bottom station bar.

FORM: Midnight transit diagram, catalog world wayfinding-cartography-signage-midnight-transit-diagram, chosen by the user as a competitive challenger over the assigned direction after one re-roll; seed key 2e83b751. Signature interaction: Оновити з G2G runs a train dot along the line from the interchange to each terminal while balances count up; hovering a branch traces its route and dims the rest.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
