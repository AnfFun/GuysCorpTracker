# WoWForever Farm

Приватний сайт для трьох партнерів: дві лінії, WoWForever (Dashboard, Deals і Computer, графік спільного компа) і Automatisation (AH batch helper, Scripts, File transfer), та особистий профіль. Wallet буде наступним етапом.

- Фронтенд: статичний SPA на Vite, React і TypeScript. На хостингу немає серверного коду.
- Бекенд: Supabase (Postgres, Auth, Row Level Security).
- Дизайн: `DESIGN.md`, прототип для порівняння лежить у `prototype/index.html`.
- Специфікація: `docs/superpowers/specs/2026-12-16-wowforever-farm-site-design.md`.

## Deals

Сторінка `/deals`: угоди, витрати, виплати й те, як ділиться дохід. Золото продають на G2G та Eldorado, обидві платформи в євро.

- Кожна угода й кожна виплата має платформу. Виплата зменшує баланс лише своєї платформи, частки рахуються від загальної суми.
- Платформи перелічені в `src/lib/platforms.ts`. Щоб додати нову, допиши її там, у тип `Platform` (`src/lib/types.ts`) і в перевірки `platform` таблиць `deals` та `payouts` новою міграцією.
- Поле створює міграція `20261231152845_deal_platforms.sql`. Застосуй її до того, як викладати сайт.

## File transfer

Сторінка `/transfer`: партнери передають одне одному тексти, скріншоти й файли (Ctrl+V будь-де на сторінці, або Choose files, далі Send). Бачать і можуть видалити всі троє.

- Таблиця `transfers`: один рядок це один текст (до 100 000 символів) або один скріншот, або один файл (з його назвою й розміром).
- Скріншоти й файли лежать у закритому бакеті `transfers` у Supabase Storage. Самі не видаляються, а безкоштовний план дає 1 ГБ на все.
- PNG, JPEG, WebP і GIF до 10 МБ видно на сторінці як скріншоти. Усе інше, до 50 МБ, це файл: його лише завантажують. Більших файлів безкоштовний план не приймає. Теку спершу запакуй у ZIP.
- Відкрита сторінка раз на 10 секунд перевіряє, чи є нове.
- Таблицю, бакет і доступ створюють міграції `20261223164856_transfers.sql` і `20261226145428_transfer_files.sql`. Застосуй їх до того, як викладати сайт.

## AH batch helper

Сторінка `/ah-batch` (`src/batches`), перенесена з локального сайту `ah-batch-helper`. Скріншот лотів предмета стає батчем і повідомленням покупцю; коли батчі закривають замовлення, сторінка веде викуп копій у випадковому порядку й перевиставлення.

- Замовлення й вивчені цифри лежать лише в браузері (localStorage, ключі `ahbh.*`): у кожного партнера й на кожному пристрої свої. База для цього не потрібна.
- Ціни читаються за зразками з `src/batches/samples` і з кожного доданого батча. Непевна ціна має бурштинову рамку. Зміниш зразки, підніми номер у ключі `BUILTIN` (`digits.ts`).
- Скріншот вкладки Cancelling в Auctionator (речі, які покупець уже виставив) сторінка впізнає сама: речі йдуть у суму замовлення за своєю ціною і в загальний викуп, без повідомлення покупцю. Те, що вже є в батчах, вдруге не додається.
- Назву предмета читає Tesseract. Його код для розпізнавання й дані (кілька МБ) браузер один раз завантажує з jsDelivr.

## Scripts

Сторінка `/scripts`: готові повідомлення для чату з покупцем, за етапами угоди, по одному на випадок. Партнери додають, змінюють і видаляють їх на самій сторінці, тексти спільні для всіх трьох.

- `{Price}` у тексті це поле, яке заповнюють перед копіюванням, `{Minutes=20}` це поле з початковим значенням.
- Тексти лежать у таблиці `scripts`. Її разом із першими 16 текстами створює міграція `20261226153328_scripts.sql`. Застосуй її до того, як викладати сайт.

## Computer

Сторінка `/computer`: хто й коли користується спільним компом. Тиждень лініями по 24 години, бронь можна перетягнути, поставити на кілька днів одразу або скопіювати з цього тижня. Твій наступний час видно ще на Dashboard і в профілі.

- Таблиця `pc_bookings`: один рядок це одна бронь. Накладки забороняє сама база, кожен змінює лише свої. Таблицю створює міграція `20261228182157_pc_bookings.sql`. Застосуй її до того, як викладати сайт.
- Відключення світла беруться з двох відкритих джерел, які читають графік Волиньобленерго (`src/data/power.ts`), кожні 5 хвилин. Черга записана там само в `QUEUE`: перевіряй її щороку після 1 жовтня. Адресу компа в код не пиши, репозиторій публічний.
- Боти, за якими записують угоди, додаються й архівуються в Settings.

## Запуск локально

Потрібні Node 24 і запущений Docker.

```bash
npm install
npx supabase start
npx supabase db reset
```

`db reset` застосовує міграцію і `supabase/seed.sql`. Seed створює трьох тестових партнерів (`vlad@test.local`, `max@test.local`, `bogdan@test.local`). Їхній спільний тестовий пароль записаний на початку `supabase/seed.sql`.

Створи `.env.local` з даними локального Supabase (`npx supabase status`):

```bash
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<ANON_KEY з npx supabase status>
```

Далі:

```bash
npm run dev
```

## Перевірки

```bash
npm test
```

```bash
npm run test:int
```

```bash
npm run test:db
```

```bash
npm run build
```

- `npm test`: розрахунки і компоненти.
- `npm run test:int`: шар даних проти локального Supabase.
- `npm run test:db`: правила бази (pgTAP).

## Запуск у продакшн

> **Увага.** Ніколи не запускай для продакшн-проєкту `supabase db reset --linked` або `supabase db push --include-seed`. `supabase/seed.sql` створює тестові акаунти партнерів з паролем, який лежить у цьому репозиторії.

Якщо безкоштовний проєкт Supabase став на паузу після тижня без активності, сайт покаже «Couldn't load data». Відкрий проєкт у панелі Supabase і натисни «Resume project».

### 1. Supabase

1. Створи проєкт на supabase.com.
2. Authentication → Sign In / Providers: вимкни «Allow new users to sign up».
3. Authentication → Users → Add user: створи три акаунти (Влад, Макс, Богдан) з увімкненим «Auto Confirm User».
4. Застосуй міграцію. Є два способи:
   - `npx supabase link --project-ref <ref>`, потім `npx supabase db push`;
   - або по черзі встав у SQL Editor і запусти кожен файл із `supabase/migrations`, від найстаршого до найновішого.
5. Відкрий `supabase/setup-production.sql`, заміни три email на справжні й запусти файл у SQL Editor. Він створює:
   - профілі;
   - лінію WoWForever;
   - двох ботів;
   - частки 50/25/25.
6. Project Settings → API: скопіюй `Project URL` і ключ `anon` (`public`). Ключ `service_role` нікуди не вставляй.

### 2. Хостинг

Сайт розгорнуто на Cloudflare Workers як статичний сайт: Worker `guyscorptracker`, адреса `https://guyscorptracker.prokofmaxwork.workers.dev`.

- Worker підключено до GitHub (Workers Builds): кожен push у `main` сам збирає й розгортає сайт.
- Build command: `npm run build`. Deploy command: `npx wrangler deploy`.
- Змінні збірки `VITE_SUPABASE_URL` і `VITE_SUPABASE_ANON_KEY` задані в Worker → Settings → Build → Variables.
- `wrangler.jsonc` віддає теку `dist` і на будь-який шлях (наприклад, `/deals`) повертає `index.html`, тож прямі посилання працюють.

Для Vercel є `vercel.json`: Build command `npm run build`, Output directory `dist`, ті самі дві змінні.

Після першого деплою:

1. Додай адресу сайту в Supabase: Authentication → URL Configuration → Site URL.
2. Звідти ж додай її в Redirect URLs.

## Якщо хтось забув пароль

Скидання пароля поштою поки немає: вбудована пошта Supabase надсилає листи тільки членам команди проєкту.

Щоб задати новий пароль, відкрий Supabase → SQL Editor і запусти:

```sql
update auth.users
set encrypted_password = extensions.crypt('НОВИЙ_ПАРОЛЬ', extensions.gen_salt('bf'))
where email = 'email@людини';
```

Передай новий пароль людині особисто.

Після входу кожен може змінити свій пароль на сторінці Profile.
