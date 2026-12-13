# VDSA Job Tracker

A job-search companion for the ~1,300-member Vanakkam DSA community: a shared job feed posted by
the admins, a personal Kanban board (**Saved → Applied → Interviewing → Offer → Closed**), a
30-day application goal, resume matching and tailoring, and member-to-member referrals.

```bash
npm install
npm run dev        # http://localhost:3000 — runs on a local database, no setup needed
npm test           # Vitest: parser, matching, resume reader, referrals, goals, board rules
npm run lint
npm run typecheck
```

To use the shared Neon database, AI resume reading and the member list, see
**[docs/SETUP.md](docs/SETUP.md)**.

## What's in it

| Page | What members do there |
|---|---|
| **Home** (`/`) | Goal ring and streak, then tabs: For you · New jobs · Saved · Follow-ups |
| **For you** (`/for-you`) | Every posted job ranked by fit (skills 50%, experience 25%, city 15%, role 10%) |
| **Job feed** (`/feed`) | All posts from the admins, filter by Today / 2 days / Week |
| **My board** (`/board`) | Their Kanban board; drag feed jobs straight onto it |
| **Resume** (`/resume`) | Upload a PDF, confirm the skills found, manage resume versions |
| **Resume builder** (`/resume/<id>`) | Edit with a LaTeX-style preview; PDF and `.tex` download; tailor for a job |
| **Reach out** (`/reach-out`) | Ask members for a referral or guidance; answer requests |
| **Profile** (`/profile`) | Completion checklist, skills, learn-next list, what they can help with |
| **Admin** (`/admin`) | Post jobs, best-fit members per post + nudge, impact dashboard, member list |

## Layout

| Path | What it is |
|---|---|
| `app/(app)/`, `app/(auth)/` | Pages. `app/api/` holds the JSON API the pages call |
| `components/` | Screens (`*View.tsx`), `AppShell` (top bar, panels, shared state), sheets and cards |
| `lib/*.ts` | Shared rules used by browser and server: `parser`, `match`, `skills`, `resumeParse`, `resumeDoc`, `referrals`, `goals`, `jobOps` |
| `lib/server/` | Server only: `schema.ts` (Drizzle tables), `db.ts`, `session.ts`, and one module per feature |
| `drizzle/` | SQL migrations (`npm run db:generate` after changing `schema.ts`) |
| `docs/SETUP.md` | Neon, admins, member list, AI key, hosting |
| `docs/DESIGN.md` | Design tokens, layouts and flows |

## Data and privacy

- Resumes are stored in the database and shown only to their owner, and to a member they asked
  for a referral while that request is open.
- Contact details (email, phone, WhatsApp, LinkedIn) are shared only after a request is accepted.
- With an `ANTHROPIC_API_KEY`, resume text is sent to the Claude API to be read; the upload page
  says so. Without a key everything stays on your server.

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
