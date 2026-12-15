# VDSA Jobs

A job-search companion for the **Vanakkam DSA** community (~1,300 members).

Admins post job openings once; every member sees them, gets a fit score against their own
resume, tailors their resume for the job, asks other members for a referral, and tracks each
application on a personal board. A 30-day application goal, a daily target and a streak keep
members applying, and an admin dashboard shows who is and who isn't.

> **Status:** every feature below is built and tested. Google sign-in is the one piece still to
> add; until then the app uses a preview sign-in (name + email) for local testing.

---

## Contents

1. [Features](#features)
2. [Quick start (local)](#quick-start-local)
3. [Connecting the Neon database](#connecting-the-neon-database)
4. [Settings (.env.local)](#settings-envlocal)
5. [Pages](#pages)
6. [How matching works](#how-matching-works)
7. [Referral rules](#referral-rules)
8. [Tech stack](#tech-stack)
9. [Project structure](#project-structure)
10. [Database tables](#database-tables)
11. [API routes](#api-routes)
12. [Scripts](#scripts)
13. [Data and privacy](#data-and-privacy)
14. [Deploying](#deploying)
15. [Roadmap](#roadmap)
16. [What the paste parser understands](#what-the-paste-parser-understands)

---

## Features

### For members

- **Job feed:** every job the admins post, newest first, with Today / Last 2 days / Last week
  filters and search. Click a job for the full details; Save it or mark it applied in one tap.
- **For you:** posted jobs ranked by how well they fit the member's profile and resume, with a
  score and a label (Strong fit, Good fit, Stretch).
- **My board:** a Kanban board with five columns: Saved → Applied → Interviewing → Offer →
  Closed. Drag cards between columns, or drag a job straight from the feed panel onto the board.
  Each job keeps its applied date, next follow-up, referral, expected CTC and notes.
- **Paste job posts:** members can also add their own jobs by pasting WhatsApp or LinkedIn posts;
  the parser turns them into cards (see the last section).
- **Motivation:**
  - a 30-day goal ring (default 50 applications; 25 or 100 also available);
  - a daily target, worked out from the goal;
  - a streak, with one missed day forgiven;
  - short encouraging messages at milestones, and a kind note when a job is closed.
- **Profile:** experience, target roles and cities, skills, a "Learn next" list, and what the
  member can help others with. A completion checklist shows what's missing.
- **Resume upload:** upload a PDF; the app reads it and suggests skills. The member confirms each
  skill, so nothing is added without their say.
- **Resume builder:** an Overleaf-style editor with a LaTeX-look preview.
  - Download as PDF or as a `.tex` file that opens in Overleaf.
  - One main resume plus a separate version for each job.
  - **Tailor for this job:** for each keyword the job asks for and the resume lacks, the member
    answers "I've used it", "Know it" or "Not yet". "Not yet" goes to the Learn next list.
  - The fit score updates live as they go, and the AI can suggest rewrites of bullet points
    (accept or edit each one).
  - The board card shows which resume version was sent.
- **Reach out:** find members who can refer you at a company or help with a topic, and send a
  request with a short note. Contact details and a WhatsApp link are shared only once the other
  member accepts.
- **Notifications:** an in-app bell for referral requests, answers and admin nudges.

### For admins (4 admins, set by email)

- **Post jobs:** paste one or many WhatsApp posts, check the preview, publish. Duplicates are
  flagged. Edit or delete any post (with undo).
- **Best-fit members:** for each post, see the members who match it best and nudge them in one
  click.
- **Impact dashboard:**
  - members applying this week and applications per member;
  - an 8-week trend and the pipeline across all boards;
  - referral numbers and tailored resumes;
  - a list of members who haven't applied this week, with a Nudge button;
  - the posts members act on most;
  - a personalised weekly recap sent to every member.
- **Member list:** paste the VDSA list (names, emails, phone numbers) to control who can sign in,
  and see who has joined.

---

## Quick start (local)

You need **Node.js 20.9 or newer** and **Git**.

```bash
git clone https://github.com/Asyedabdulrahman/vdsa-job-tracker.git
cd vdsa-job-tracker
npm install
npm run dev
```

Open **http://localhost:3000**. With no settings, the app uses a built-in local database
(stored in `.data/pglite`) with sample job posts, so it works straight away. Sign in with any
name and email on the preview sign-in page.

**On Windows PowerShell 5.1**, run the commands one at a time (it doesn't support `&&`) and use
`npm.cmd` instead of `npm`:

```powershell
git clone https://github.com/Asyedabdulrahman/vdsa-job-tracker.git
cd vdsa-job-tracker
npm.cmd install
npm.cmd run dev
```

To make yourself an admin locally, create `.env.local` with
`ADMIN_EMAILS=your-email@example.com` and sign in with that email.

---

## Connecting the Neon database

Full step-by-step guide: **[docs/SETUP.md](docs/SETUP.md)**. In short:

1. Create a free project at neon.tech and copy its connection string.
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` and `SESSION_SECRET`.
   **Never commit `.env.local` or paste its contents anywhere.**
3. Create the tables:
   ```bash
   npm run db:migrate
   ```
4. Start the app: `npm run dev`.

---

## Settings (`.env.local`)

All settings are optional for local use. `.env.example` lists them with comments.

| Setting | What it does | Default |
|---|---|---|
| `DATABASE_URL` | Neon / Postgres connection string | Local built-in database |
| `SESSION_SECRET` | Signs the login cookie (16+ random characters). Required in production with a database | Dev-only value |
| `ADMIN_EMAILS` | Comma-separated admin emails | None |
| `REQUIRE_MEMBER_LIST` | `true` = only emails on the admin member list can sign in | `false` |
| `ALLOW_PREVIEW_SIGNIN` | Preview sign-in (no password). On in development, off in production | — |
| `ANTHROPIC_API_KEY` | Turns on AI resume reading and bullet suggestions | Off (keyword matching) |
| `AI_MODEL` | Claude model used for AI features | `claude-opus-5-5` |
| `AI_DAILY_LIMIT` | AI suggestions per member per day | `20` |
| `SEED_SAMPLE_DATA` | Add sample posts to an empty database | `true` locally, `false` with Neon |
| `DB_AUTO_MIGRATE` | Create/update tables when the app starts | `true` |
| `DB_POOL_MAX` | Max database connections | `5` |
| `PGLITE_DIR` | Folder for the local built-in database | `.data/pglite` |

---

## Pages

| Page | Path | Who |
|---|---|---|
| Home | `/` | Goal ring, streak, then tabs: For you · New jobs · Saved · Follow-ups |
| For you | `/for-you` | Jobs ranked by fit |
| Job feed | `/feed` | All admin posts with filters |
| My board | `/board` | Personal Kanban board |
| Resume | `/resume` | Upload, confirm skills, manage versions |
| Resume builder | `/resume/<id>` | Edit, preview, download, tailor |
| Tailor for a job | `/resume/tailor?for=<postId>` | Opens or creates the version for that job |
| Reach out | `/reach-out` | Find helpers; `?tab=requests` for requests |
| Profile | `/profile` | Profile, skills, Learn next, what you can help with |
| Admin | `/admin` | Jobs · Impact · Member list (admins only) |
| Sign in | `/signin` | Preview sign-in |
| Onboarding | `/onboarding` | First-time profile questions |

Open jobs and panels have their own address (`?job=…`, `?paste=1`), so Back closes them and a
refresh keeps them open. On phones the top bar becomes a bottom tab bar.

---

## How matching works

Each job post's requirements (skills, experience, city, role) are read from the post. The member's
confirmed skills, experience, target cities and roles come from their profile and resume.

| Part | Weight |
|---|---|
| Skills the job asks for that the member has | 50% |
| Experience in the job's range | 25% |
| City match (or remote) | 15% |
| Role match | 10% |

Scores of 80+ are **Strong fit**, 60+ **Good fit**. Skill names are normalised (for example
"JS", "Javascript" and "JavaScript" are the same skill). Matching runs in the browser for members
and on the server for the admin's best-fit list, using the same code (`lib/match.ts`).

---

## Referral rules

- A member can have at most **3 open requests**.
- Referral requests need an uploaded resume, and the helper must have listed that company.
- Each helper sets a **weekly limit**; full helpers can't be asked until a slot frees up.
- Requests expire after **7 days** without an answer.
- No duplicate requests to the same person for the same thing.
- Contact details are shared only after the helper accepts.
- Paid referrals are discouraged in the app (they usually break company policy).

---

## Tech stack

| Part | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4; fonts DM Sans, DM Mono and Instrument Serif |
| Database | Postgres on Neon in production; PGlite (Postgres in-process) locally |
| ORM | Drizzle ORM and drizzle-kit migrations |
| AI | Anthropic SDK (Claude), with keyword fallback when no key is set |
| PDF reading | unpdf |
| Tests | Vitest |
| Sign-in | Signed session cookie; Google sign-in (Firebase) planned |

---

## Project structure

```
app/
  (app)/            Signed-in pages: home, for-you, feed, board, resume, reach-out, profile, admin
  (auth)/           Sign-in and onboarding
  api/              JSON API used by the pages (see below)
  globals.css       Colours, fonts, resume paper and print styles
components/
  AppShell.tsx      Top bar, panels, shared state (jobs, posts, goal, matches)
  *View.tsx         One screen per page
  *Sheet.tsx        Pop-ups: job, post, paste, matches
  ResumeBuilder.tsx Editor, live preview and tailoring panel
lib/
  parser.ts         Reads WhatsApp/LinkedIn job posts
  match.ts          Fit score
  skills.ts         Skill names and aliases
  resumeParse.ts    Turns resume text into structured sections
  resumeDoc.ts      Resume document format and LaTeX export
  referrals.ts      Referral rules shared by browser and server
  goals.ts          Goal ring, daily target, streak, messages
  memberList.ts     Reads a pasted member list
  server/           Server only: schema.ts, db.ts, session.ts, ai.ts, and one file per feature
drizzle/            SQL migrations
scripts/migrate.ts  Creates/updates tables in the database
docs/
  SETUP.md          Neon, admins, member list, AI key, hosting
  DESIGN.md         Design tokens, layouts and flows
  ui-snapshots/     Screenshots of saved UI versions
```

---

## Database tables

| Table | Holds |
|---|---|
| `members` | Everyone who has signed in, with role (member/admin) |
| `profiles` | Experience, cities, roles, links, what they can help with, weekly referral limit |
| `member_skills` | Each member's skills: confirmed, suggested or learning |
| `allowed_members` | The VDSA member list used to limit sign-in |
| `resumes` | Uploaded resumes and the text read from them |
| `resume_files` | The original PDF files |
| `resume_docs` | Resumes made in the builder: main version and per-job versions |
| `posts` | Jobs posted by admins, with their requirements |
| `jobs` | Each member's board cards (status, dates, notes, resume sent) |
| `referral_requests` | Referral and guidance requests and their status |
| `notifications` | In-app notifications |
| `events` | Activity log used for streaks and the impact dashboard |

After changing `lib/server/schema.ts`, run `npm run db:generate` to create a migration.

---

## API routes

All routes need a signed-in member; `admin/*` and post publishing need an admin.

| Route | Methods | Purpose |
|---|---|---|
| `/api/auth/signin`, `/signout`, `/config` | POST, GET | Sign in and out |
| `/api/me` | GET, PATCH | Current member, profile and goal |
| `/api/jobs`, `/api/jobs/[id]`, `/move`, `/import`, `/restore` | GET, POST, PATCH, DELETE | Board cards |
| `/api/posts`, `/api/posts/[id]`, `/restore` | GET, POST, PATCH, DELETE | Admin job posts |
| `/api/posts/[id]/matches`, `/nudge` | GET, POST | Best-fit members and nudges |
| `/api/resume`, `/api/resume/file` | GET, POST | Upload and download the resume |
| `/api/skills` | POST | Confirm, add, mark "learning" or remove skills |
| `/api/resume-docs`, `/[id]`, `/[id]/suggest` | GET, POST, PUT, DELETE | Builder versions and AI suggestions |
| `/api/helpers` | GET | Members who can refer or guide |
| `/api/referrals`, `/[id]`, `/[id]/resume` | GET, POST, PATCH | Requests, answers, requester's resume |
| `/api/notifications` | GET, POST | Bell notifications |
| `/api/admin/impact`, `/nudge`, `/recap`, `/members` | GET, POST, DELETE | Impact dashboard and member list |

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the app at http://localhost:3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Run the tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm run db:migrate` | Create or update the database tables |
| `npm run db:generate` | Make a migration after changing the schema |
| `npm run db:studio` | Browse the database in Drizzle Studio |

---

## Data and privacy

- Resumes are visible only to their owner, and to a member they asked for a referral while that
  request is open.
- Contact details (email, phone, WhatsApp, LinkedIn) are shared only after a request is accepted.
- With an `ANTHROPIC_API_KEY`, resume text is sent to the Claude API to be read; the upload page
  tells members this. Without a key everything stays on your server.
- Secrets live only in `.env.local`, which git ignores. Only the blank `.env.example` is in the
  repository.
- The database connection verifies the server's TLS certificate.
- India's DPDP Act (2023) applies to resumes and phone numbers: get consent and honour requests to
  delete data.

---

## Deploying

The simplest host is **Vercel** (Google Cloud Run also works). Import the repository, add the
settings from `.env.local` in the host's environment settings (set `SESSION_SECRET` and
`DATABASE_URL`), and deploy. Steps in [docs/SETUP.md](docs/SETUP.md#8-putting-it-online-vercel).

---

## Roadmap

- [ ] Google sign-in (Firebase), limited to VDSA members
- [ ] Email notifications (today they are in-app only)
- [ ] Put it online and run a 6–8 week pilot with VDSA members
- [ ] Later: more resume templates, full LaTeX mode, community activity, WhatsApp reminders

---

## What the paste parser understands

- WhatsApp key/value posts (`Company : Qualcomm`), case-insensitive, with aliases:
  Role/Position/Title/Designation, Exp/Experience/YOE, Salary/CTC/Package, Link/Apply/URL, and more
- `*bold*`, `_italic_`, `~strike~`, emojis, bullets and numbered lists
- Values on the line after the label, and multi-line sections (JD, Requirements, Skills…) → `jd`
- Emoji-labelled lines (`📍 Bengaluru`, `💰 15-20 LPA`, `🔗 https://…`)
- One post listing several roles → one card per role
- Free text: `Qualcomm is hiring XR Engineers in Bengaluru`, `Hiring: SDE II at Google, Hyderabad`,
  `Amazon | SDE 2 | Hyderabad`, `Data Analyst at Swiggy, Bengaluru`
- Bare lists of links (company guessed from the careers domain or ATS URL)
- WhatsApp chat exports (`[08/12/26, 10:30 AM] Name: …`)
- Several posts at once: split on each new `Company` line, separator lines, chat headers and blank
  lines between free-text posts
- Falls back to the first URL in a post; picks up city, experience and salary from prose
- Duplicates are flagged by normalised apply link (tracking params, `www.` and trailing `/` ignored)
