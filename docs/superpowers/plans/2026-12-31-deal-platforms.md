# Платформи продажу: план робіт

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deal і виплата знають свою платформу (G2G або Eldorado), сайт показує баланс кожної та Total, а таблиця угод має фільтр за платформою.

**Architecture:** Поле `platform` у `deals` і `payouts`, перелік платформ на сайті в одному файлі `src/lib/platforms.ts`. Баланси рахує `onPlatforms()` у `money.ts`. Частки, як і раніше, рахуються від загального балансу.

**Tech Stack:** Postgres (Supabase, pgTAP), React 19, TypeScript, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-31-deal-platforms-design.md`

## Global Constraints

- Платформи: `g2g` («G2G») і `eldorado` («Eldorado»), у такому порядку. PlayerAuctions не додаємо.
- Усі суми в євро, рахуються в цілих центах (`toCents`, `sumEur`).
- Інтерфейс англійською. Точні написи: «Deals», «On platforms now», «Your share now», «Total», «All platforms», «G2G, Eldorado».
- Нових залежностей немає.
- `npm run test:db` і `npm run test:int` не запускати одночасно: вони ділять локальну базу.
- Коміти, пуш і міграція продакшн-бази лише після слова Макса.

## Review Focus

- Влад натиснув «Use all», а потім змінив платформу: сума лишається, але попередження порівнює її вже з новою платформою (задача 3).
- Влад переносить виплату з Eldorado на G2G: доступна сума на G2G не включає цю виплату (задача 3).
- Undo після видалення виплати з Eldorado повертає її на Eldorado, а не на G2G (задача 2).
- Стара відкрита вкладка сайту редагує виплату з Eldorado без `p_platform`: платформа не змінюється (задача 1).
- Фільтр Eldorado, коли там ще немає deals: таблиця каже «No deals yet», підсумок €0.00 (задача 4).

---

### Задача 1: Платформа в базі

**Files:**
- Create: `supabase/migrations/<UTC timestamp>_deal_platforms.sql`
- Create: `supabase/tests/platforms.test.sql`

**Interfaces:**
- Produces: `deals.platform`, `payouts.platform`: `text not null default 'g2g' check (platform in ('g2g', 'eldorado'))`; `save_payout(p_id, p_date, p_amount, p_note, p_returns, p_shared_ids default null, p_platform text default null) returns uuid`; `delete_payout(p_id)` додатково повертає ключ `platform`.

- [ ] **Крок 1: тест pgTAP.** Власник із seed (`…0001`), перевірки:
  - deal без платформи має `g2g`; deal з `'eldorado'` зберігається; `'playerauctions'` дає помилку `23514`;
  - `save_payout` без `p_platform` створює виплату `g2g`; з `'eldorado'` створює `eldorado`; з `'playerauctions'` дає `23514`;
  - повторний `save_payout` виплати Eldorado без `p_platform` лишає `eldorado`; з `'g2g'` переносить на `g2g`;
  - `delete_payout(...)->>'platform'` дорівнює платформі виплати.
- [ ] **Крок 2:** `npm run test:db`, новий файл падає: колонки `platform` немає.
- [ ] **Крок 3: міграція.** Стару `save_payout(uuid, date, numeric, text, jsonb, uuid[])` видалити й створити з новим параметром. Тіло те саме, крім вставки (`coalesce(p_platform, 'g2g')`) і оновлення (`platform = coalesce(p_platform, platform)`). Повторити `revoke`/`grant execute` для нової сигнатури.
- [ ] **Крок 4:** `npx supabase migration up`, потім `npm run test:db`: усі файли проходять, старі тести виплат без змін.

### Задача 2: Типи, шар даних і розрахунки

**Files:**
- Create: `src/lib/platforms.ts`
- Modify: `src/lib/types.ts`, `src/lib/money.ts`, `src/data/api.ts`
- Test: `src/lib/money.test.ts`, `src/data/api.int.test.ts`; у літерали `Deal` і `Payout` в інших тестах додати `platform: 'g2g'`

**Interfaces:**
- Produces:
  - `type Platform = 'g2g' | 'eldorado'` у `types.ts`; обов'язкове `platform: Platform` у `Deal` і `Payout`;
  - `PLATFORMS: { id: Platform; name: string }[]` і `platformName(p: Platform): string` у `platforms.ts`;
  - `onPlatforms(deals: Deal[], payouts: Payout[]): { income: number; paidOut: number; balance: number; by: Record<Platform, number> }` замість `g2g`;
  - `balanceSplit` замість `g2gSplit`, `balanceShares` замість `g2gShares`, сигнатури ті самі;
  - `platform` у `DealInput` і `PayoutInput`.

- [ ] **Крок 1: тест розрахунків.** G2G 400 і Eldorado 100.10 завершені, Eldorado 99 «in progress», виплата 30.05 з Eldorado:

```ts
expect(onPlatforms(deals, payouts)).toEqual({ income: 500.1, paidOut: 30.05, balance: 470.05, by: { g2g: 400, eldorado: 70.05 } });
```

- [ ] **Крок 2: інтеграційні тести.** Deal з `platform: 'eldorado'` після видалення й Undo лишається `eldorado`. Виплата з `platform: 'eldorado'` після `deletePayout` і `savePayout(gone)` лишається `eldorado`.
- [ ] **Крок 3:** `npx vitest run src/lib/money.test.ts` падає: `onPlatforms` немає.
- [ ] **Крок 4:** реалізувати, оновити всі виклики старих назв.
- [ ] **Крок 5:** `npm test`, потім `npm run test:int`: проходять.

### Задача 3: Вибір платформи у формах

**Files:**
- Modify: `src/deals/DealDialog.tsx`, `src/deals/PayoutDialog.tsx`, `src/styles/site.css` (`.g2gnow` стає `.platnow`, `data-testid` стає `platform-now`)
- Test: `src/deals/DealDialog.test.tsx`, `src/deals/PayoutDialog.test.tsx`

**Interfaces:**
- Consumes: `PLATFORMS`, `platformName`, `onPlatforms().by`.

- [ ] **Крок 1: тести deal.** Новий deal без вибору зберігає `platform: 'g2g'`; після `pickOption('Platform', 'Eldorado')` зберігає `'eldorado'`; deal з Eldorado відкривається з «Platform Eldorado» і зберігається з тією самою платформою.
- [ ] **Крок 2: тести виплати.** G2G 400, Eldorado 100:
  - нова виплата показує «On G2G now€400.00», після вибору Eldorado «On Eldorado now€100.00», «Use all €100.00» ставить `100`, `savePayout` отримує `platform: 'eldorado'`;
  - «Use all €400.00», потім Eldorado: видно «That's more than the €100.00 on Eldorado now.»;
  - редагування виплати 30 з Eldorado показує €100.00 (70 + 30), після вибору G2G €400.00.
- [ ] **Крок 3:** обидва файли падають: списку Platform немає.
- [ ] **Крок 4:** реалізувати через наявний `Dropdown`. Порядок полів deal: Bot & where і Date, Platform і Gold, сума окремим рядком. У виплаті Platform стоїть над рядком балансу.
- [ ] **Крок 5:** `npx vitest run src/deals`: проходить.

### Задача 4: Позначка й фільтр у All deals

**Files:**
- Modify: `src/deals/DealsTable.tsx`, за потреби `src/styles/site.css`
- Test: `src/deals/DealsTable.test.tsx`

- [ ] **Крок 1: тести.** d1 (12 Dec, €11, G2G), d2 (13 Dec, €6.80, Eldorado):
  - кнопка «Eldorado» лишає один рядок з позначкою «Eldorado» і підсумок €6.80; «All platforms» повертає два рядки;
  - Eldorado разом із періодом лише 12 Dec: «No deals yet», підсумок €0.00.
- [ ] **Крок 2:** тести падають: кнопок немає.
- [ ] **Крок 3:** другий ряд `.chips` з `role="group"` і `aria-label="Platform"`, у першого `aria-label="Server"`. Платформа входить у ключ `useShowMore`. Позначка `.tag2` поруч із ботом, «in progress on …» з назвою платформи.
- [ ] **Крок 4:** `npx vitest run src/deals/DealsTable.test.tsx`: проходить.

### Задача 5: Схема, написи й документи

**Files:**
- Modify: `src/deals/NetDiagram.tsx`, `src/deals/DealsPage.tsx`, `src/deals/Operations.tsx`, `src/deals/PayoutDetails.tsx`, `src/dashboard/DashboardPage.tsx`, `src/shell/Shell.tsx`, `README.md`, `PRODUCT.md`
- Test: відповідні `*.test.tsx`

- [ ] **Крок 1: тести.**
  - Схема, широка й телефон: тексти «Total», «€500.00», «G2G €400.00», «Eldorado €100.00»; без угод на Eldorado видно «Eldorado €0.00»; напису «on G2G now» немає.
  - Operations: «On platforms now» у підсумку; дохід «final amount after commission · Eldorado · entered by Vlad»; виплата «from Eldorado · no expenses returned · entered by Vlad».
  - Деталі виплати: «€35.60 withdrawn from G2G · …». Dashboard: «withdrew €300.00 from G2G», «On platforms now» у маршруті, «Your share now».
  - Shell: станція «Deals».
- [ ] **Крок 2:** тести падають на старих написах.
- [ ] **Крок 3:** реалізувати. На схемі чотири рядки біля точки: Total, сума, G2G, Eldorado.
- [ ] **Крок 4:** `npm test` і `npm run build`: проходять. `grep -rn "G2G" src` лишає тільки назву платформи й старий тип «G2G payout fee».
- [ ] **Крок 5: перегляд у браузері** на локальній базі: форма deal, форма виплати, фільтр, схема на 1280 і 375 px. Текст не налазить на лінії. Тестові записи прибрати.
