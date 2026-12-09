# VDSA Job Tracker

A Kanban job-application tracker for the VDSA community. Paste job posts from WhatsApp (or
anywhere else), and track each one through **Saved → Applied → Interviewing → Offer → Closed**.

Phase 1 is UI only: no backend, no auth. Data lives in the browser's `localStorage`.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # parser, CSV, status rules and store tests (Vitest)
npm run lint
npm run typecheck
```

## Layout

| Path                 | What it is                                                                 |
| -------------------- | -------------------------------------------------------------------------- |
| `lib/types.ts`       | `Job`, statuses and field lists                                            |
| `lib/store.ts`       | `JobRepository` interface + `LocalStorageJobRepository`                    |
| `lib/useJobs.ts`     | React hook over the repository — the only thing components talk to         |
| `lib/parser.ts`      | Job-post parser and duplicate detection                                    |
| `lib/jobs.ts`        | Domain rules: applied-date stamping, follow-up due, search, safe links     |
| `lib/csv.ts`         | CSV export with formula-injection guard                                    |
| `lib/feed.ts`        | Shared job feed: `FeedRepository`, sample posts, date filters, "time ago"  |
| `lib/useFeed.ts`     | React hook over the feed, plus the "New since last visit" rule             |
| `app/(app)/`         | Routes: `/` Home, `/board`, `/feed`, `/admin`, sharing one layout          |
| `components/`        | `AppShell` (menu, panels, shared state), `HomeView`, `BoardView`, `FeedView`, `AdminView`, `Feed`, `Board`, `JobCard`, `EditSheet`, `ImportSheet`, `PostSheet`, `ui` |
| `docs/DESIGN.md`     | Design tokens, layouts and flows                                           |

## Swapping in a real backend

Components never touch storage. To move to Neon/Postgres, implement `JobRepository` in
`lib/store.ts` with `fetch` calls to an API and export it as `jobRepository`. The interface is
already async; `subscribe` can be backed by polling or a websocket.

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
