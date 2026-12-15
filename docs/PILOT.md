# VDSA Jobs — Pilot Plan

A **pilot** is a small, time-boxed trial of VDSA Jobs with a group of members before it is opened
to the whole community (~1,300 members). It answers one question:

> **Does VDSA Jobs make members apply to more jobs, and keep applying?**

---

## 1. Why run a pilot

| Reason | What it gives us |
|---|---|
| Find problems cheaply | Bugs, confusing screens and missing features surface with ~150 people, not 1,300 |
| Prove it works | Real numbers on whether members apply more because of the app |
| Real feedback | Learn what members use, ignore or ask for before investing more time and money |
| Protect trust | A shaky first launch to the whole community is hard to recover from |

---

## 2. Who and how long

| Item | Plan |
|---|---|
| Group size | **100–200 members** (one or two batches) |
| Mix | Freshers and experienced members; active and less active members |
| Duration | **6–8 weeks** |
| Admins | The 4 VDSA admins post jobs and watch the Impact dashboard |
| Support | One WhatsApp group for pilot members to report problems and ideas |

Pick members who will give honest feedback, not only the most active ones — the pilot must show
whether the app helps people who are *not* applying today.

---

## 3. Before the pilot starts (checklist)

- [ ] Google sign-in working, limited to VDSA members
- [ ] Neon database connected (`docs/SETUP.md`)
- [ ] App online (Vercel or Cloud Run) with its link ready to share
- [ ] 4 admin emails set in `ADMIN_EMAILS`
- [ ] Pilot members added to the member list (Admin → Member list), `REQUIRE_MEMBER_LIST=true`
- [ ] Decision made on AI resume reading (Claude API key) and members informed
- [ ] At least 20–30 fresh job posts published so the feed isn't empty on day one
- [ ] **Baseline recorded:** how many of these members applied to jobs in the 4 weeks *before* the
      pilot (from WhatsApp activity or a quick form). Without a baseline we can't show improvement.

---

## 4. Timeline

| Week | Focus |
|---|---|
| 0 | Onboarding session (15–20 min): sign in, complete profile, upload resume, set the 30-day goal |
| 1–2 | Daily job posts; admins nudge members who haven't applied; fix urgent bugs fast |
| 3–4 | Push resume tailoring and Reach out (referrals); first weekly recap; mid-pilot feedback form |
| 5–6 | Keep posting and nudging; watch whether activity holds or drops off |
| 7–8 | Final feedback form, a few 10-minute calls, compare numbers with the baseline, decide |

---

## 5. What to measure

Most of these are on the admin **Impact** tab.

| Metric | Why it matters | Target (suggested) |
|---|---|---|
| **Weekly active appliers** — members who applied at least once in the week | The main signal | **60%+** of pilot members |
| **Applications per member per week** | Volume drives interviews | **5+** |
| **Resume uploaded** | Needed for matching and referrals | **80%+** |
| **Tailored resumes** | Shows the builder is useful | **30%+** of members tailor at least one |
| **Referral requests sent / accepted** | Shows the community helps | Acceptance **50%+** |
| **Interviews and offers recorded** | The real outcome | Higher than the baseline period |
| **Retention** — still active in weeks 5–6 | Shows a habit, not a novelty | **50%+** of week-1 actives |

Targets are a starting point; adjust once the baseline is known.

---

## 6. Feedback

- **WhatsApp support group** for bugs and quick ideas, checked daily.
- **Mid-pilot form (week 3–4):** what is useful, what is confusing, what is missing.
- **Final form (week 7–8):** "Would you be disappointed if VDSA Jobs went away?"
  (Very / Somewhat / Not) — if 40%+ say *Very*, that's a strong sign of product fit.
- **5–10 short calls** with members who stopped using it, to learn why.

---

## 7. Deciding after the pilot

| Result | Decision |
|---|---|
| Numbers clearly up vs baseline, members want to keep it | **Open to all VDSA members**; then consider other communities or colleges |
| Mixed: some features used, others ignored | Fix or remove what's ignored, run a second short pilot |
| No real change | Talk to members, find the real blocker, rethink before a wider launch |

---

## 8. Risks and how we handle them

| Risk | Plan |
|---|---|
| Members sign up but don't come back | Weekly recap, nudges from admins, daily target and streak |
| Not enough jobs in the feed | Admins commit to posting daily during the pilot |
| Referral spam or pressure on referrers | Built-in limits: 3 open requests, weekly cap per referrer, 7-day expiry |
| Privacy concerns about resumes and phone numbers | Clear notice at upload, contacts shared only after acceptance, delete on request (DPDP Act) |
| Bugs slow members down | One owner checks the support group daily; urgent fixes within a day |

---

## 9. Owners

| Role | Who |
|---|---|
| Pilot lead | _to fill_ |
| Admins posting jobs | _4 admins_ |
| Support group owner | _to fill_ |
| Tech fixes | _to fill_ |
