# WoWForever Farm

Приватний сайт для трьох партнерів: Gold farm, G2G deals і особистий профіль. Wallet буде наступним етапом.

- Фронтенд: статичний SPA на Vite, React і TypeScript. На хостингу немає серверного коду.
- Бекенд: Supabase (Postgres, Auth, Row Level Security).
- Дизайн: `DESIGN.md`, прототип для порівняння лежить у `prototype/index.html`.
- Специфікація: `docs/superpowers/specs/2026-12-16-wowforever-farm-site-design.md`.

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
   - або встав вміст `supabase/migrations/20261216000001_stage1.sql` у SQL Editor і запусти.
5. Відкрий `supabase/setup-production.sql`, заміни три email на справжні й запусти файл у SQL Editor. Він створює:
   - профілі;
   - лінію WoWForever;
   - двох ботів;
   - частки 50/25/25.
6. Project Settings → API: скопіюй `Project URL` і ключ `anon` (`public`). Ключ `service_role` нікуди не вставляй.

### 2. Хостинг

Налаштування для обох варіантів однакові:

- Build command: `npm run build`
- Output directory: `dist`
- Змінні середовища: `VITE_SUPABASE_URL` і `VITE_SUPABASE_ANON_KEY`

Підтримка прямих посилань (наприклад, `/deals`) уже є в репозиторії: `vercel.json` для Vercel і `public/_redirects` для Cloudflare Pages.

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
