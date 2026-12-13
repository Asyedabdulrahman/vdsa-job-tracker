# Setting up VDSA Jobs

The app runs with **no setup** on your laptop: it keeps its data in a local database in the
`.data` folder. Follow this guide when you're ready to use the real, shared database (Neon) and,
optionally, AI resume reading.

Never paste keys or connection strings into chat, GitHub or WhatsApp. They go only in a file
called `.env.local` on your laptop (and in your hosting provider's settings). Git ignores that
file, so it never gets uploaded.

---

## 1. Create the Neon database (5 minutes)

1. Sign up at **neon.tech** (the free plan is enough to start).
2. **Create project** → name it `vdsa-jobs` → pick the region closest to your members
   (Asia Pacific, Singapore, for India).
3. On the project dashboard, click **Connect**. Copy the **connection string**. It looks like
   `postgresql://…@….neon.tech/neondb?sslmode=require`.

## 2. Put the settings in `.env.local`

In the project folder on your laptop, copy the example file:

```powershell
copy .env.example .env.local
```

Open `.env.local` in Notepad or VS Code and fill in:

| Setting | What to put |
|---|---|
| `DATABASE_URL` | The Neon connection string from step 1 |
| `SESSION_SECRET` | Any long random text, 32+ characters (signs the login cookie) |
| `ADMIN_EMAILS` | Your 4 admins' emails, separated by commas |
| `SEED_SAMPLE_DATA` | `true` the first time, if you want sample job posts to try with |

Remove the `#` at the start of each line you fill in. To make a random secret in PowerShell:

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

## 3. Create the tables

```powershell
npm.cmd run db:migrate
```

You should see `Database is up to date.` The app also does this by itself on first start.

## 4. Start the app

```powershell
npm.cmd run dev
```

Open http://localhost:3000, sign in with one of the admin emails, and you'll see **Admin** in
the profile menu.

## 5. Limit sign-in to VDSA members (when you're ready)

1. In the app: **Admin → Member list** → paste your members' emails (one per line; a copied
   spreadsheet works).
2. In `.env.local`, set `REQUIRE_MEMBER_LIST=true` and restart the app.

Admins can always sign in.

## 6. AI resume reading (optional)

Without a key, the app reads resumes and job posts with a keyword list, and the "Suggest
rewrites" button explains that AI isn't on. With a key, Claude reads resumes and posts more
accurately and suggests bullet rewrites.

1. Get a key at **console.anthropic.com** → API keys.
2. Add `ANTHROPIC_API_KEY=…` to `.env.local` and restart.

**Cost:** about $0.04 to read one resume with the default model (Claude Opus 5.5), so roughly
**$50–60 to read all ~1,300 members' resumes once**. Bullet suggestions are limited to 20 per
member per day (`AI_DAILY_LIMIT`). To spend less, set `AI_MODEL=claude-sonnet-5-5` (about half
the price) or `AI_MODEL=claude-haiku-5-5` (much cheaper, a little less accurate).

If the AI declines or fails on a request, the app automatically retries on a fallback model and
then falls back to keyword reading, so uploads never get stuck.

## 7. Sign-in with Google (later)

Today's sign-in is a **preview**: email and name, no password. It is on in development and **off
in production** unless you set `ALLOW_PREVIEW_SIGNIN=true` (only for a private demo). Firebase
Google sign-in is the next step before sharing the app with members; the database already has
the `firebase_uid` column for it.

## 8. Putting it online (Vercel)

1. Push the code to GitHub (already done on the `claude/pensive-bell-c1ii7z` branch).
2. At **vercel.com** → **Add New → Project** → import the repository.
3. In **Settings → Environment Variables**, add the same settings as your `.env.local`
   (`DATABASE_URL`, `SESSION_SECRET`, `ADMIN_EMAILS`, `REQUIRE_MEMBER_LIST`, and optionally
   `ANTHROPIC_API_KEY`).
4. Deploy. Tables are created automatically on the first request.

---

## All settings

| Setting | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | (none: local database) | Postgres / Neon connection string |
| `SESSION_SECRET` | dev-only value | Signs the login cookie. **Required in production** |
| `ADMIN_EMAILS` | (none) | Comma-separated admin emails. Locally, the first person to sign in becomes admin |
| `REQUIRE_MEMBER_LIST` | `false` | `true` = only emails on Admin → Member list can sign in |
| `ALLOW_PREVIEW_SIGNIN` | on in dev, off in production | Email-only sign-in until Firebase is connected |
| `ANTHROPIC_API_KEY` | (none) | Turns on AI resume and post reading and bullet suggestions |
| `AI_MODEL` | `claude-opus-5-5` | Which Claude model the AI features use |
| `AI_DAILY_LIMIT` | `20` | AI bullet suggestions per member per day |
| `SEED_SAMPLE_DATA` | `false` with Neon | Add sample job posts to an empty database |
| `DB_AUTO_MIGRATE` | `true` | Create and update tables on start |
| `DB_POOL_MAX` | `5` | Database connections per server |
