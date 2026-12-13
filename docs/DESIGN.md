# VDSA Job Tracker — UI design

Phase 1 is UI only. Data lives in `localStorage` behind `lib/store.ts`.

> **v7 (current):** **Paper** theme is the default, inspired by engineerpath.site's palette: warm paper (#f5f3ed panel, #ebe9e0 frame), olive-black ink (#262822), one terracotta accent (#df623f) used sparingly (dots, ring, tab underline, focus). Main buttons are dark ink with a pressed bottom edge (`--primary-*`); selected states are quiet ink-on-paper (`--select-*`). Fonts: DM Sans, DM Mono for small uppercase labels, Instrument Serif italic for emphasis ("to go.", "jobs"). Tighter corners (6–12px). Hero banner on a faint dot grid. Indigo, Ocean and Teal remain under Appearance; Copper was removed (too close to Paper).

> **v6.1:** the default layout is **Focus**: the top bar (pill navigation) with the focused Home (hero progress banner, then tabs). The floating dock was removed. Dashboard and Sidebar stay available under Appearance; a stored "dock" choice maps to Focus.

> **v6:** three desktop layouts, picked under Appearance (sidebar footer, or the palette button in the top bar / dock): **A Sidebar** (side menu, two-column Home), **B Top bar** (pill navigation, dashboard tiles: progress, pipeline, last 7 days, new jobs, saved, follow-ups), **C Dock** (floating bottom dock with hover labels, focused Home with a hero progress banner and tabs). Phones keep the stacked Home and bottom tab bar in all three. Pages size themselves with `--chrome` (see `lib/layout.ts`).

> **v5.1:** theme switcher in the sidebar (dots on phones) to compare looks: Indigo (saved default), Ocean, Teal, Copper. Themes only swap CSS variables in `app/globals.css`; the choice is remembered per device (`vdsa-job-tracker:theme:v1`) and applied before first paint.

> **v5:** professional palette. Cool slate neutrals (frame #f5f6f8, ink #101828, lines #e4e7ec) and one indigo brand colour (#4f46e5) for primary buttons, the active nav icon, selected filters, focus rings, the goal ring and drop targets. "V" logo mark; feed Save is a soft indigo secondary button.

> **v4.5:** the feed-post modal uses the job modal's layout (960px, two columns): the
> post as read-only fields on the left; on the right the Application panel, dotted and dashed,
> saying "Not on your board yet" with I applied / Save to board. On phones those two actions sit
> in the bottom bar.
>
> **v4.4:** clicking any feed card opens the post's full details (`?post=<id>`):
> location, experience, salary, posted, apply link, job description, with Open apply link / Save /
> I applied. Once a post is on the member's board, clicking it opens their own copy instead. Home's
> feed is "New jobs": only posts not yet saved or applied; the Job feed page lists every post.
>
> **v4.3:** Home's "Apply next" card is now "Saved · apply next": a list of every saved
> job, oldest first. Each row opens the job's modal; the arrow opens the apply link and "I applied"
> moves it to Applied. Every clickable element shows the pointer cursor (set in `globals.css`).
> Beside the board the feed panel is "New jobs" (posts not yet on your board); elsewhere saved
> posts read "In Saved", "In Applied"… Export CSV was removed.
>
> **v4.2:** the sidebar slides closed to a 48px rail (300ms width transition, content fades).
> Board columns share the width equally (min 188px) and fill the screen height; each column and
> the feed panel beside it scroll vertically only.
>
> **v4.1:** Home is two columns: the job feed runs top to bottom on the left (its own
> scroll, every post), and the right column stacks rows: greeting, Your progress, Apply next,
> Follow up today (only when due). "Recently updated" was removed. The desktop sidebar can be
> hidden (button or `[`) and resized by dragging its edge (184–340px, double-click resets); both
> are remembered on the device.
>
> **v4:** job feed + admin. Routes `/` Home, `/feed`, `/board`, `/admin` share one
> layout (`AppShell`). Home uses the full width: job feed on the left, progress (compact 64px goal
> ring) and "Apply next" in the middle, follow-ups and recent changes on the right (stacks on
> phones). Page titles are 20px, body text 12–14px. The feed has Recent / Today / Last 2 days /
> Last week filters; members tap Save or (desktop) drag a post onto a board column. Admins paste
> posts to publish, edit or delete them; deleting removes Saved-only copies from boards and keeps
> applied ones. Phone bottom bar: Home · Feed · + · Board. Feed data is on-device sample data until
> sign-in (Firebase, VDSA members only, 4 admins) and Neon Postgres are connected.
>
> **v3:** light gray and white, same layout as the v2 Conhigh-style shell. Light gray
> frame and side menu (`#f0f0ee`), white main panel and cards, gray columns (`#f4f4f2`), near-black
> text and primary buttons (`#18181b`), Geist throughout, semibold for headlines. Colour only for
> status dots and the follow-up badge/border. Panels (edit, new job, paste) are a centered modal on
> desktop and a full-screen page with a back arrow on phones; the open panel is in the URL
> (`?job=<id>`, `?job=new`, `?paste=1`). Desktop: side menu + panel. Phone: bottom bar
> (Home · Board · + · Paste). Screens: Home and Board.

## Principles

- **Quiet by default.** Neutral greys, one ink colour for primary actions, colour only where it
  carries meaning (status dots, the follow-up badge, duplicate/warning chips).
- **Phone first.** Most of the 1,300 members open this from a WhatsApp link on a phone, so every
  flow works one-handed at 375px: big tap targets (≥ 40px), bottom sheets, native selects/date pickers.
- **Paste, don't type.** The fastest path in is pasting a post. Manual entry is always one tap away.

## Tokens

| Token          | Light     | Dark      | Use                          |
| -------------- | --------- | --------- | ---------------------------- |
| `bg`           | `#fafafa` | `#09090b` | App background               |
| `surface`      | `#ffffff` | `#131316` | Cards, sheets, inputs        |
| `surface-2`    | `#f4f4f5` | `#1c1c20` | Columns, tabs, subtle fills  |
| `line`         | `#e4e4e7` | `#27272a` | Hairline borders             |
| `fg`           | `#18181b` | `#fafafa` | Text                         |
| `muted`        | `#71717a` | `#a1a1aa` | Secondary text               |
| `accent`       | `#18181b` | `#fafafa` | Primary buttons (ink)        |

Status dots: Saved `zinc-400`, Applied `sky-500`, Interviewing `violet-500`, Offer `emerald-500`,
Closed `rose-400`. Follow-up due: amber chip. Type: Geist, 13–15px body, 600 weight for company names.
Radius: 12px cards, 16px sheets, full pills for chips.

## Layout

**Mobile (< 768px)**

```
┌──────────────────────────────┐
│ ▣ VDSA Jobs     ⤓  Paste  ＋ │  sticky header
│ [🔍 Search company, role… ] │
│ (Saved 4)(Applied 2)(Interv…│  scrollable status tabs with counts
├──────────────────────────────┤
│ ┌──────────────────────────┐ │
│ │ Qualcomm               ↗ │ │  card: company, role, meta row,
│ │ XR Software Engineer     │ │  badges, status pill (native select)
│ │ Bengaluru · 3–5 yrs      │ │
│ │ [Follow-up due]  ● Saved▾│ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

Sheets slide up from the bottom (max 92dvh) with a sticky action footer.

**Desktop (≥ 768px)**: one header row (brand · search · Export · Paste posts · New job), then five
columns side by side. Cards drag between and within columns; a 2px ink line shows the drop slot.
Sheets become a 480px drawer from the right.

## Flows

1. **First visit** — the board is replaced by a welcome panel: *Paste job posts* (primary),
   *Add manually*, *Try a sample*. "Your data stays on this device."
2. **Paste posts** — textarea on top, live preview below. Each parsed job is a row with a checkbox,
   company (inline input if missing), role, location, link host and chips: *Duplicate*, *No link*,
   *Company needed*. Duplicates start unchecked. Footer: **Add N to Saved**.
   Accepts WhatsApp key/value posts, emoji-labelled posts, “X is hiring Y in Z” sentences,
   `Company | Role | City` lines, multi-role posts (one card per role) and bare lists of links.
3. **Edit** — tap a card. Sections: Job · Application · Details. Changing status to Applied fills
   *Applied on* with today. Delete is two-step (*Delete* → *Confirm delete*), then a toast offers
   **Undo** for 6s.
4. **Search** filters all columns by company, role or location; counts follow the filter.
5. ~~Export CSV~~ removed in v4.3 (not needed).

## Empty states

| Column       | Copy                                                          |
| ------------ | ------------------------------------------------------------- |
| Saved        | Jobs you want to apply to land here.                          |
| Applied      | Move a job here once you've applied — we'll stamp the date.   |
| Interviewing | Track interview rounds here.                                  |
| Offer        | Fingers crossed. Offers show up here.                         |
| Closed       | Rejected, withdrawn or expired.                               |
| (search)     | No matches in this column.                                    |
