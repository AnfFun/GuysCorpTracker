---
name: WoWForever Farm
description: A private gold-and-money ledger for three partners, drawn as a midnight metro network in soft red and black.
colors:
  enamel-black: "#131215"
  panel-enamel: "#1a191d"
  panel-raised: "#222026"
  frame-line: "#2c2a31"
  frame-line-strong: "#3d3a43"
  porcelain-ink: "#e2ddd7"
  porcelain-ink-soft: "#b8b2ac"
  muted-ink: "#918b86"
  signal-scarlet: "#d63c47"
  button-scarlet: "#c4333e"
  scarlet-text: "#ef7177"
  bone-line: "#cfc7bd"
  dimmed-track: "#47444d"
  service-amber: "#e3a63d"
  coin-gold: "#d9a441"
  coin-silver: "#aaa59e"
  coin-copper: "#c47c4c"
  on-scarlet: "#fff6f4"
typography:
  display:
    fontFamily: "Fira Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "92px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Fira Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "40px"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "0.01em"
  figure:
    fontFamily: "Fira Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.15
  title:
    fontFamily: "Fira Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.1em"
  body:
    fontFamily: "Fira Sans, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  body-sm:
    fontFamily: "Fira Sans, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  label:
    fontFamily: "Fira Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.09em"
  button:
    fontFamily: "Fira Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "15.5px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.09em"
rounded:
  line-cap: "3px"
  tag: "6px"
  control: "10px"
  panel: "14px"
  dialog: "18px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.button-scarlet}"
    textColor: "{colors.on-scarlet}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 20px"
    height: "48px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.porcelain-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 20px"
    height: "48px"
  button-small:
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "44px"
  link-action:
    textColor: "{colors.scarlet-text}"
    typography: "{typography.label}"
    height: "44px"
  input:
    backgroundColor: "{colors.enamel-black}"
    textColor: "{colors.porcelain-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "10px 14px"
    height: "48px"
  chip:
    textColor: "{colors.porcelain-ink-soft}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.porcelain-ink}"
    textColor: "{colors.enamel-black}"
  panel:
    backgroundColor: "{colors.panel-enamel}"
    textColor: "{colors.porcelain-ink}"
    rounded: "{rounded.panel}"
    padding: "20px 22px"
  station-tag:
    textColor: "#170f10"
    typography: "{typography.label}"
    rounded: "{rounded.tag}"
    padding: "5px 8px"
  dialog:
    backgroundColor: "{colors.panel-enamel}"
    textColor: "{colors.porcelain-ink}"
    rounded: "{rounded.dialog}"
    padding: "24px"
  toast:
    backgroundColor: "{colors.porcelain-ink}"
    textColor: "{colors.enamel-black}"
    rounded: "12px"
    padding: "6px 6px 6px 16px"
---

# Design System: WoWForever Farm

## Overview

**Creative North Star: "The Midnight Transit Diagram"**

Money and gold travel like a metro network after dark. Each project is a line, each bot a station, G2G a ringed interchange, and the three partners are terminals at the ends of the branches. The ground is enamel black with one panel layer; ink is porcelain softened well below white, so the red-and-black brief reads calm rather than alarming. One scarlet is the active route: the reader's own branch, the line being travelled, the "you" marker. Everything else is bone, porcelain or dimmed track.

Density is that of a transit map legend: condensed uppercase station labels, tabular figures, thin 1px enamel frames, and fat 5-6px route strokes with round caps. Structure is drawn as lines and stations rather than tiles: the rail navigation is a vertical line with station dots, the fee arithmetic is a route strip, the farm totals sit on a horizontal line, the login is three terminals on one red line. Future projects ("biomes") appear as dashed lines labelled "будується".

The red and black are pinned by the brand commitment with soft contrast: body ink measures about 13.8:1 on the ground and muted ink about 5.5:1, so nothing is pure white on pure black.

**Key Characteristics:**
- Enamel-black ground, one panel layer, 1px frames, 14px panel radius.
- One signal scarlet for the active route and "you"; everything else neutral.
- Fira Sans Condensed caps for labels and figures, Fira Sans with tabular numerals for prose.
- Lines with round caps, filled station dots with a ground-coloured halo, ringed interchanges, bends only at 45° and 90°.
- Gold amounts in WoW coin units with gold, silver and copper letters.

## Colors

A soft-contrast red-on-black transit palette: warm near-blacks, porcelain inks, one scarlet route, and three coin metals.

### Primary
- **Signal Scarlet** (`signal-scarlet`): the active route. Your own branch in the network, the project line in the rail, the rail's station-line spine, the route strip, the farm line, the "you" roundel ring, the live dot, the mobile bar's active marker, the train dot's ring. Never a text colour: on the ground it measures only about 4.1:1.
- **Button Scarlet** (`button-scarlet`): the primary button fill only, and text selection. This is a cited deviation from the contract's single scarlet: on-scarlet text (`on-scarlet`) on Signal Scarlet measures about 4.3:1, below 4.5:1 for 15.5px caps labels; on Button Scarlet it reaches about 5.1:1. The two reds sit close enough to read as one hue.
- **Scarlet Text** (`scarlet-text`): the only red text tint (about 6.5:1 on the ground). Link actions, negative amounts, the "processing" status, validation errors, the focus ring, the input caret, the selected-account check.

### Secondary
- **Bone Line** (`bone-line`): the second line ink. Second bot line, completed-departure station dots.
- **Line inks for further stations** (`#8f8197`, `#b5835f`, `#6f93a6`, `#9aa36d`): muted mauve, clay, steel and olive, assigned to bots added after the first two. They carry stations, legends, chart stacks and station tags, never routes to a partner.

### Tertiary
- **Service Amber** (`service-amber`): service alerts only (alert icons, stale-snapshot warnings).
- **Coin Gold / Coin Silver / Coin Copper** (`coin-gold`, `coin-silver`, `coin-copper`): only the `g`, `s`, `c` unit letters after gold amounts. The digits stay in ink.

### Neutral
- **Enamel Black** (`enamel-black`): page ground, input fill, station-dot halos on the ground.
- **Panel Enamel** (`panel-enamel`): the one panel layer (panels, station cards, partner cards, dialogs, menus), and the hover fill of rail rows.
- **Panel Raised** (`panel-raised`): selected rail row and hover on items already inside a panel.
- **Frame Line** (`frame-line`): 1px panel frames, row dividers, rail border.
- **Frame Line Strong** (`frame-line-strong`): control borders (inputs, chips, pills, icon buttons, dialog frame), table header rule.
- **Porcelain Ink** (`porcelain-ink`): primary text, station dots, interchange ring, selected chip fill, toast fill.
- **Porcelain Ink Soft** (`porcelain-ink-soft`): secondary text, outline-button border, unselected navigation.
- **Muted Ink** (`muted-ink`): labels, metadata, units, dashed "будується" lines.
- **Dimmed Track** (`dimmed-track`): other partners' branches and every non-traced branch. Decorative only; it carries no text.

### Named Rules
**The One Route Rule.** Signal Scarlet marks the active route and "you", and nothing decorative. If a red stroke does not answer "whose money, which way", it should be bone, porcelain or dimmed track.

**The Scarlet Split Rule.** Fills behind light text use Button Scarlet; strokes and dots use Signal Scarlet; red text uses Scarlet Text. No fourth red.

**The Coin Letter Rule.** Gold reads as g/s/c, and only the unit letters take the coin metals.

**The Amber Is Service Rule.** Amber means a service alert. It never decorates and never marks money.

## Typography

**Display Font:** Fira Sans Condensed (with Roboto Condensed, Arial Narrow)
**Body Font:** Fira Sans (with system-ui, -apple-system, Segoe UI)

**Character:** Condensed caps are the signage voice: station names, panel headings, labels and every large figure. Fira Sans carries sentences and table cells, always with tabular numerals so columns of euros and gold align. Both load from Google Fonts.

### Hierarchy
- **Display** (600, 92px, 1; 64px under 640px): your own balance on Каса, the one oversized figure per view. Currency and decimals step down to porcelain-soft.
- **Headline** (600, 40px, 1.05, uppercase; 32px under 640px): the view title.
- **Figure** (600, 26-28px, 1.15): station totals, partner balances, farm-line totals. Smaller figures in lists and the route strip run at 17-22px in the same face.
- **Title** (600, 15px, 0.1em, uppercase): panel headings; 13px in the rail, 18px in dialogs.
- **Body** (400, 16px, 1.5, tabular numerals): prose, inputs; table cells at 15px; descriptive lines capped at 68ch.
- **Body small** (400, 13-14px): metadata under rows and stations, hints, captions.
- **Label** (600, 12.5-13px, 0.08-0.09em, uppercase): field labels, table headers, definition terms, tags.
- **Button** (600, 15.5px, 0.09em, uppercase; 14px small): buttons, link actions, chips at 14px with 0.06em.

### Named Rules
**The Signage Caps Rule.** Condensed text is uppercase and tracked (0.04-0.1em; tighter for names, wider for labels and headings). Fira Sans is never uppercased.

**The Tabular Ledger Rule.** Every number uses tabular figures; amounts align right in tables.

## Layout

Desktop (1024px and up) is a two-column shell: a 252px sticky network rail on the left (brand, Лінії with project lines and dashed biomes, the station-line navigation Каса / Фарм голди / Угоди G2G, then G2G sync status and the Kyiv clock pinned to the bottom), and the main column with horizontal padding of clamp(16px, 2.6vw, 40px). The 72px top bar is sticky and gains a frame line once scrolled.

On Каса, from 1100px the hero splits about 0.85 : 1.15 between the balance and the network diagram; the three panels below (departures, alerts, route strip) sit in a 1.15 : 1 : 0.9 row. Фарм and Угоди split into a main column and a 380px or 1 : 1.25 side column from 1180px, the side sticky at 88px.

Under 1024px the rail disappears: the brand moves into the top bar and a fixed bottom station bar (five slots, 56px targets, safe-area padding) takes over navigation. Under 640px panels pad 16px, the balance drops to 64px, and the ledger and deals tables reflow from columns into two- and three-line grid rows with less important columns hidden. The network diagram recomputes its geometry for narrow widths (under 560px) rather than scaling.

Spacing runs on 4 / 8 / 12 / 16 / 20 / 28px; 20px is the gap between panels and sections, panels pad 20px by 22px. Interactive targets are at least 44px.

## Elevation & Depth

Flat and tonal. Depth is the ground, one panel layer, and a raised tone for selection; frames are 1px lines. Station dots carry a ring of the surface colour behind them (a zero-offset spread, not a shadow) so they knock out the line they sit on, as on a printed map.

### Shadow Vocabulary
- **Station halo** (`box-shadow: 0 0 0 3px var(--bg)` or `var(--panel)`; 4px on the farm line): knocks a dot out of its line. Matches whatever surface the line sits on.
- **Input focus glow** (`box-shadow: 0 0 0 3px rgba(239,113,119,.18)`): with a Scarlet Text border on focus.
- **Toast lift** (`box-shadow: 0 14px 34px rgba(0,0,0,.5)`): the only cast shadow, for the floating toast.

### Named Rules
**The Single Layer Rule.** One panel layer on the ground. Panels do not nest inside panels; inside a panel, separation is a frame line.

## Shapes

Corners are gently rounded and scale with the object: tags 6px, controls and rail rows 10px, panels and cards 14px, dialogs 18px, pills and chips fully round. Route strokes are 5-6px with 3px round caps and joins. Stations are filled porcelain circles; interchanges and terminal stations are rings (ground-filled with a thick porcelain border); the "you" roundel is a ring in Signal Scarlet with an initial inside. Network lines run only horizontally, vertically or at 45°. Planned lines are 3px dashed muted strokes. Adding a station is a dashed-frame card.

## Components

### Buttons
Confident, signage-like, uppercase.
- **Shape:** 10px radius, 48px tall (44px small), 20px side padding.
- **Primary:** Button Scarlet fill and border, on-scarlet text. One per view: ВИВЕСТИ on Каса, the submit in dialogs.
- **Hover / Focus:** primary darkens with a 14% black overlay (24% when pressed); outline buttons brighten their border to porcelain and take a 6% porcelain wash. Press nudges 1px down. Focus is a 2px Scarlet Text outline at 2px offset. Transitions 0.16s.
- **Outline:** transparent with a porcelain-soft 1px border (РУХ КОШТІВ, Оновити з G2G). Busy state spins the icon.
- **Link action:** Scarlet Text caps, no underline, 44px tall; turns porcelain on hover.

### Chips
- **Style:** pill, 1px strong frame, condensed caps, an optional 14 by 5px line swatch in the bot's ink.
- **State:** pressed chips invert to porcelain fill with black text.

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** Panel Enamel on the ground.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px Frame Line; your own partner card takes a 55% Signal Scarlet frame.
- **Internal Padding:** 20px by 22px for panels, 18px by 20px for station cards, 16px by 18px for partner cards.

### Inputs / Fields
- **Style:** ground-filled, 1px strong frame, 10px radius, 48px tall, Fira Sans 16px. Labels above in condensed caps, muted.
- **Focus:** border turns Scarlet Text with a soft 3px scarlet glow.
- **Error / Disabled:** errors are Scarlet Text 14px below the field; disabled buttons drop to 45% opacity.

### Navigation
- **Rail stations:** a vertical Signal Scarlet line with porcelain station dots; labels in 16px condensed caps, porcelain-soft. The current station becomes a ring (ground fill, 4px porcelain border) and its label turns porcelain. Hover gives a Panel Enamel row.
- **Lines list:** each project is a 5px line swatch with its name and a small caption; biomes are dashed. The selected line sits on Panel Raised, and the station line below shows its stations in its own ink (WoWForever Signal Scarlet, Automatisation `#6f93a6`). The button at the left of the top bar folds the rail into a 72px strip: line swatches and station icons, the current one on Panel Raised. The mobile bar shows one line's stations and an item that leads to the other line.
- **Mobile:** the fixed bottom bar, muted caps under icons; the current item turns porcelain with a 30 by 4px Signal Scarlet bar on its lower edge.

### Network Diagram (signature)
The Каса and Угоди views draw the money's route as SVG: bot stations on their own line inks merge on 45° bends into a short scarlet trunk, reach the ringed G2G interchange (with the fee beneath it), and branch on 45° bends to three partner terminals labelled with name, share and amount. Your own branch is Signal Scarlet with a filled terminal; the others are dimmed track with ring terminals. Hovering or focusing a terminal (each is a focusable button) traces that branch in scarlet and fades the other labels to 55%. **Оновити з G2G** runs a porcelain train dot with a scarlet ring along every branch from the interchange to the terminals (1100ms, 140ms stagger, ease-out cubic) while the Каса balance counts up (900ms after a 500ms delay). Reduced motion turns off the trains, the count-up, the trace transition and row flashes.

### Assistant
A 60px circle in the bottom right corner of every page, above the phone's bar: a round picture in a 2px Bone Line ring, with a second ring that grows to 1.55 and fades over 2.4s. Bone, not scarlet: the assistant is nobody's route. The ring is still while the chat is open and with reduced motion. The open chat takes the place of the circle, and the pirate moves to its head: a 440px Panel Enamel window with the dialog radius, as tall as the screen up to 860px, and the whole screen on a phone. On a low screen (up to 640px) it is 500px wide, 8px from the edges and denser. The field stands in one row with its buttons. The toast stays above all of it. A number in a button-scarlet badge on the circle counts what is new. Another partner's message is a block with a Bone Line frame, so that it is neither yours nor the pirate's. A card in it is an Enamel Black block with a 14px radius: a small muted caps title, label and value rows, one primary and one outline button. A saved card loses its buttons and says so; a replaced or undone one turns to a dashed frame and fades. A table in it is the same block: the title and what was looked for, an outlined eye button in the corner, figures in the condensed face, and the first five rows in three or four columns. The eye opens an 820px dialog with every row and column and the total. A row that is a record leads to it on the Deals page, with the dotted underline of other row links; the row it led to lights up in Strong Frame Line for a moment and keeps a Raised Panel ground.

### Motion
The site moves as a metro does (Макс, 31.12.2026: more modern, with transitions everywhere). All of it is in `src/styles/motion.css` and `src/ui/motion.ts`.
- **What travels goes along a line.** The ring of the open station slides along the rail to the next one (460ms), the red mark along the phone's bar. A page comes from the side it lies on: up or down with the rail, left or right with the bar (360ms, 18px).
- **Routes are drawn the way the money goes:** bots to total to partners on Deals, top to your share on the dashboard. This is the page's one authored moment.
- **Arriving slows down, leaving is quicker.** `--out` is `cubic-bezier(.16,1,.3,1)`; dialogs and the chat take about 320ms to come and 160ms to go. Nothing bounces.
- **Numbers roll only when they change** (600ms), never on arrival, and end on the exact figure.
- **The assistant:** the window grows out of the circle, words come into focus, a small train runs between two stations while it thinks and the pirate rocks, a saved card draws its tick.
- **Less motion:** `--move` is 0 and nothing travels, rolls or loops; things still fade.

### Route Strip and Station Line
The fee arithmetic (sale, G2G fee, team, your share) is a vertical scarlet line with station dots, interchange rings for the transfer points and a scarlet dot on your row. Farm totals per bot sit on a horizontal scarlet line that turns vertical under 760px. Station cards show bags, auction and pending as a short line in the bot's ink.

### Departures and Alerts
Incoming sales read as a departures board: a status dot (bone when done, scarlet ring while processing), the deal and time, and the amount in condensed figures, divided by frame lines. Service alerts use an amber icon with a body line and a muted detail.

## Do's and Don'ts

### Do:
- **Do** draw structure as lines and stations: 5-6px round-capped strokes, filled dots with a surface-coloured halo, rings for interchanges and the current station.
- **Do** keep Signal Scarlet for the active route and "you", Button Scarlet for fills under light text, Scarlet Text for red words.
- **Do** write gold as g/s/c with coin-metal unit letters, and every number in tabular figures.
- **Do** set labels, headings and figures in Fira Sans Condensed caps tracked 0.04-0.1em, prose in Fira Sans.
- **Do** keep contrast soft: porcelain ink on enamel black, never pure white on pure black.
- **Do** give every interactive target at least 44px and a 2px Scarlet Text focus outline.
- **Do** turn off trains, count-ups and flashes under reduced motion.

### Don't:
- **Don't** put light text on Signal Scarlet; it falls to about 4.3:1.
- **Don't** use amber for anything but service alerts.
- **Don't** nest panels or add cast shadows to panels and cards.
- **Don't** bend network lines at angles other than 45° and 90°.
- **Don't** build the view from KPI tiles under an icon sidebar; the navigation is the network rail.
