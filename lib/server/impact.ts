import "server-only";
/**
 * The admin impact dashboard: is the app getting members to apply? Computed on request from the
 * boards, members and the events log (a community of a few thousand fits easily in memory).
 */
import { and, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { parseMemberList } from "../memberList";
import { STATUSES, type Status } from "../types";
import { getDb } from "./db";
import { notify } from "./notify";
import { allowedMembers, events, jobs, members, posts, profiles, referralRequests, resumes } from "./schema";

const DAY = 24 * 3600_000;

/** YYYY-MM-DD `n` days before `today`. */
function daysBefore(today: string, n: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

export interface InactiveMember {
  id: string;
  name: string;
  email: string;
  lastApplied: string;
  saved: number;
  hasResume: boolean;
}

export interface ImpactReport {
  members: { onboarded: number; activeWeek: number; withResume: number; offeringHelp: number; onList: number };
  week: { appliers: number; applications: number; perApplier: number; applierShare: number };
  trend: { weekStart: string; applications: number; appliers: number }[];
  pipeline: Record<Status, number>;
  referrals: { sent: number; accepted: number; referred: number; acceptRate: number };
  tailored: number;
  inactive: InactiveMember[];
  topPosts: { id: string; company: string; role: string; saved: number; applied: number }[];
}

export async function impactReport(today: string): Promise<ImpactReport> {
  const db = await getDb();
  const since30 = new Date(Date.now() - 30 * DAY);
  const [people, boardRows, resumeRows, refRows, tailoredRows, postRows, listCount] = await Promise.all([
    db
      .select({ id: members.id, name: members.name, email: members.email, lastSeenAt: members.lastSeenAt, canReferAt: profiles.canReferAt, helpTopics: profiles.helpTopics })
      .from(members)
      .innerJoin(profiles, eq(profiles.memberId, members.id))
      .where(isNotNull(members.onboardedAt)),
    db.select({ memberId: jobs.memberId, status: jobs.status, appliedOn: jobs.appliedOn, sourcePostId: jobs.sourcePostId }).from(jobs),
    db.select({ memberId: resumes.memberId }).from(resumes),
    db.select({ status: referralRequests.status, kind: referralRequests.kind }).from(referralRequests).where(gte(referralRequests.createdAt, since30)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(events)
      .where(and(eq(events.type, "resume_tailored"), gte(events.createdAt, since30))),
    db.select({ id: posts.id, company: posts.company, role: posts.role }).from(posts).where(isNull(posts.deletedAt)),
    db.select({ n: sql<number>`count(*)::int` }).from(allowedMembers),
  ]);

  const weekAgo = daysBefore(today, 6); // today and the 6 days before it
  const withResume = new Set(resumeRows.map((r) => r.memberId));
  const onboarded = new Set(people.map((p) => p.id));
  const applied = boardRows.filter((j) => j.status !== "saved" && j.appliedOn && onboarded.has(j.memberId));

  const thisWeek = applied.filter((j) => j.appliedOn >= weekAgo && j.appliedOn <= today);
  const appliers = new Set(thisWeek.map((j) => j.memberId));

  const trend = Array.from({ length: 8 }, (_, i) => {
    const end = daysBefore(today, i * 7);
    const start = daysBefore(today, i * 7 + 6);
    const rows = applied.filter((j) => j.appliedOn >= start && j.appliedOn <= end);
    return { weekStart: start, applications: rows.length, appliers: new Set(rows.map((r) => r.memberId)).size };
  }).reverse();

  const pipeline = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const j of boardRows) if (j.status in pipeline) pipeline[j.status as Status]++;

  const lastApplied = new Map<string, string>();
  const savedCount = new Map<string, number>();
  for (const j of boardRows) {
    if (j.status === "saved") savedCount.set(j.memberId, (savedCount.get(j.memberId) ?? 0) + 1);
    else if (j.appliedOn && j.appliedOn > (lastApplied.get(j.memberId) ?? "")) lastApplied.set(j.memberId, j.appliedOn);
  }
  const inactive = people
    .filter((p) => !appliers.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, email: p.email, lastApplied: lastApplied.get(p.id) ?? "", saved: savedCount.get(p.id) ?? 0, hasResume: withResume.has(p.id) }))
    .sort((a, b) => a.lastApplied.localeCompare(b.lastApplied) || b.saved - a.saved)
    .slice(0, 300);

  const perPost = new Map<string, { saved: number; applied: number }>();
  for (const j of boardRows) {
    if (!j.sourcePostId) continue;
    const c = perPost.get(j.sourcePostId) ?? { saved: 0, applied: 0 };
    if (j.status === "saved") c.saved++;
    else c.applied++;
    perPost.set(j.sourcePostId, c);
  }
  const topPosts = postRows
    .map((p) => ({ ...p, ...(perPost.get(p.id) ?? { saved: 0, applied: 0 }) }))
    .sort((a, b) => b.applied - a.applied || b.saved - a.saved)
    .slice(0, 15);

  const refs = refRows.filter((r) => r.kind === "referral");
  const answered = refs.filter((r) => ["accepted", "referred", "declined"].includes(r.status));
  const accepted = refs.filter((r) => r.status === "accepted" || r.status === "referred").length;

  return {
    members: {
      onboarded: people.length,
      activeWeek: people.filter((p) => p.lastSeenAt && p.lastSeenAt.getTime() > Date.now() - 7 * DAY).length,
      withResume: people.filter((p) => withResume.has(p.id)).length,
      offeringHelp: people.filter((p) => p.canReferAt.length || p.helpTopics.length).length,
      onList: listCount[0]?.n ?? 0,
    },
    week: {
      appliers: appliers.size,
      applications: thisWeek.length,
      perApplier: appliers.size ? Math.round((thisWeek.length / appliers.size) * 10) / 10 : 0,
      applierShare: people.length ? Math.round((appliers.size / people.length) * 100) : 0,
    },
    trend,
    pipeline,
    referrals: {
      sent: refs.length,
      accepted,
      referred: refs.filter((r) => r.status === "referred").length,
      acceptRate: answered.length ? Math.round((accepted / answered.length) * 100) : 0,
    },
    tailored: tailoredRows[0]?.n ?? 0,
    inactive,
    topPosts,
  };
}

/** A friendly push for members who haven't applied this week. */
export async function nudgeInactive(adminId: string, memberIds: string[]): Promise<number> {
  const ids = [...new Set(memberIds)].slice(0, 2000);
  await notify(ids, {
    kind: "nudge",
    title: "One application today?",
    body: "New jobs that fit you are waiting. Open For you and apply to one: it takes 10 minutes.",
    href: "/for-you",
  });
  const db = await getDb();
  await db.insert(events).values({ memberId: adminId, type: "nudge_inactive", data: { count: ids.length } });
  return ids.length;
}

/** Each member's own week in numbers, sent to the bell. */
export async function sendWeeklyRecap(adminId: string, today: string): Promise<number> {
  const db = await getDb();
  const people = await db.select({ id: members.id }).from(members).where(isNotNull(members.onboardedAt));
  if (!people.length) return 0;
  const ids = people.map((p) => p.id);
  const weekAgo = daysBefore(today, 6);
  const rows = await db.select({ memberId: jobs.memberId, status: jobs.status, appliedOn: jobs.appliedOn }).from(jobs).where(inArray(jobs.memberId, ids));
  const newPosts = (await db.select({ n: sql<number>`count(*)::int` }).from(posts).where(and(isNull(posts.deletedAt), gte(posts.postedAt, new Date(Date.now() - 7 * DAY)))))[0]?.n ?? 0;

  const stats = new Map<string, { applied: number; interviews: number }>();
  for (const r of rows) {
    const s = stats.get(r.memberId) ?? { applied: 0, interviews: 0 };
    if (r.status !== "saved" && r.appliedOn >= weekAgo && r.appliedOn <= today) s.applied++;
    if (r.status === "interviewing") s.interviews++;
    stats.set(r.memberId, s);
  }
  // One notification per member, worded for their week.
  for (const id of ids) {
    const s = stats.get(id) ?? { applied: 0, interviews: 0 };
    await notify([id], {
      kind: "system",
      title: s.applied ? `Your week: ${s.applied} ${s.applied === 1 ? "application" : "applications"}${s.interviews ? `, ${s.interviews} in interviews` : ""}` : "Your week: no applications yet",
      body: s.applied ? `${newPosts} new jobs were posted this week. Keep the streak going.` : `${newPosts} new jobs were posted this week. Start with the best fit in For you.`,
      href: s.applied ? "/" : "/for-you",
    });
  }
  await db.insert(events).values({ memberId: adminId, type: "weekly_recap", data: { count: ids.length } });
  return ids.length;
}

// ---------------------------------------------------------------------------
// The VDSA member list (who may sign in when REQUIRE_MEMBER_LIST=true)

export interface ListedMember {
  email: string;
  name: string;
  phone: string;
  batch: string;
  joined: boolean;
}

export async function listAllowed(): Promise<{ total: number; joined: number; items: ListedMember[]; required: boolean }> {
  const db = await getDb();
  const rows = await db.select().from(allowedMembers).orderBy(allowedMembers.email).limit(5000);
  const joinedEmails = new Set((await db.select({ email: members.email }).from(members)).map((m) => m.email.toLowerCase()));
  const items = rows.map((r) => ({ email: r.email, name: r.name, phone: r.phone, batch: r.batch, joined: joinedEmails.has(r.email.toLowerCase()) }));
  return { total: items.length, joined: items.filter((i) => i.joined).length, items, required: process.env.REQUIRE_MEMBER_LIST === "true" };
}

export async function addAllowed(text: string): Promise<number> {
  const rows = parseMemberList(text).slice(0, 5000);
  if (!rows.length) return 0;
  const db = await getDb();
  // Emails are unique ignoring case: replace any existing rows for these emails.
  await db.transaction(async (tx) => {
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      await tx.delete(allowedMembers).where(inArray(sql`lower(${allowedMembers.email})`, chunk.map((r) => r.email)));
      await tx.insert(allowedMembers).values(chunk);
    }
  });
  return rows.length;
}

export async function removeAllowed(email: string) {
  const db = await getDb();
  await db.delete(allowedMembers).where(sql`lower(${allowedMembers.email}) = ${email.toLowerCase()}`);
}
