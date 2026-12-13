import "server-only";
/**
 * Reach out: the directory of members who refer or help, and requests between members.
 * Limits keep it fair for referrers: each sets a weekly capacity, a member has at most
 * MAX_OPEN_REQUESTS waiting at once, and unanswered requests expire after REQUEST_DAYS.
 */
import { and, desc, eq, gte, inArray, isNotNull, lt, ne, or, sql } from "drizzle-orm";
import {
  MAX_OPEN_REQUESTS,
  REQUEST_DAYS,
  sameCompany,
  whatsappLink,
  type Helper,
  type ReachRequest,
  type RequestKind,
  type RequestStatus,
} from "../referrals";
import { getDb } from "./db";
import { HttpError, badRequest, notFound } from "./http";
import { notify } from "./notify";
import { events, jobs, members, posts, profiles, referralRequests, resumes, type ReferralRow } from "./schema";

const WEEK = 7 * 24 * 3600_000;
/** Requests that use up a referrer's weekly slots. */
const COUNTED: RequestStatus[] = ["pending", "accepted", "referred"];

async function expireOld() {
  const db = await getDb();
  await db
    .update(referralRequests)
    .set({ status: "expired" })
    .where(and(eq(referralRequests.status, "pending"), lt(referralRequests.expiresAt, new Date())));
}

/** Requests each member received in the last 7 days that count against their capacity. */
async function usedSlots(memberIds: string[]): Promise<Map<string, number>> {
  if (!memberIds.length) return new Map();
  const db = await getDb();
  const rows = await db
    .select({ id: referralRequests.referrerId, n: sql<number>`count(*)::int` })
    .from(referralRequests)
    .where(
      and(
        inArray(referralRequests.referrerId, memberIds),
        inArray(referralRequests.status, COUNTED),
        gte(referralRequests.createdAt, new Date(Date.now() - WEEK)),
      ),
    )
    .groupBy(referralRequests.referrerId);
  return new Map(rows.map((r) => [r.id, r.n]));
}

/** Members who offer referrals or guidance, best match first. */
export async function listHelpers(memberId: string, filter: { company?: string; topic?: string; q?: string } = {}): Promise<Helper[]> {
  await expireOld();
  const db = await getDb();
  const rows = await db
    .select({ m: members, p: profiles })
    .from(members)
    .innerJoin(profiles, eq(profiles.memberId, members.id))
    .where(
      and(
        ne(members.id, memberId),
        isNotNull(members.onboardedAt),
        or(sql`cardinality(${profiles.canReferAt}) > 0`, sql`cardinality(${profiles.helpTopics}) > 0`),
      ),
    )
    .limit(2000);
  const used = await usedSlots(rows.map((r) => r.m.id));
  const q = (filter.q ?? "").trim().toLowerCase();
  return rows
    .map(
      ({ m, p }): Helper => ({
        id: m.id,
        name: m.name || "VDSA member",
        headline: p.headline,
        currentCompany: p.currentCompany,
        currentRole: p.currentRole,
        yearsExperience: p.yearsExperience,
        canReferAt: p.canReferAt,
        helpTopics: p.helpTopics,
        slotsLeft: Math.max(0, p.referralCapacity - (used.get(m.id) ?? 0)),
      }),
    )
    .filter((h) => !filter.company || h.canReferAt.some((c) => sameCompany(c, filter.company!)))
    .filter((h) => !filter.topic || h.helpTopics.some((t) => t.toLowerCase() === filter.topic!.toLowerCase()))
    .filter(
      (h) =>
        !q ||
        [h.name, h.headline, h.currentCompany, h.currentRole, ...h.canReferAt, ...h.helpTopics].some((x) => x.toLowerCase().includes(q)),
    )
    .sort((a, b) => Number(b.slotsLeft > 0) - Number(a.slotsLeft > 0) || b.yearsExperience - a.yearsExperience || a.name.localeCompare(b.name));
}

export interface NewRequest {
  referrerId: string;
  kind: RequestKind;
  company: string;
  role: string;
  applyLink: string;
  topic: string;
  note: string;
  postId?: string;
  jobId?: string;
}

/** A status note on the member's own board card, unless they wrote their own referral note there. */
const AUTO_REFERRAL = /^(Referral requested|Referral accepted|Referred by|Referral declined) /;
async function noteOnJob(requesterId: string, jobId: string | null, text: string) {
  if (!jobId) return;
  const db = await getDb();
  const [job] = await db.select({ referral: jobs.referral }).from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.memberId, requesterId))).limit(1);
  if (!job || (job.referral && !AUTO_REFERRAL.test(job.referral))) return;
  await db.update(jobs).set({ referral: text, updatedAt: new Date() }).where(and(eq(jobs.id, jobId), eq(jobs.memberId, requesterId)));
}

export async function createRequest(requesterId: string, r: NewRequest): Promise<{ id: string }> {
  if (r.referrerId === requesterId) throw badRequest("You can't send a request to yourself.");
  await expireOld();
  const db = await getDb();

  const [target] = await db.select({ m: members, p: profiles }).from(members).innerJoin(profiles, eq(profiles.memberId, members.id)).where(eq(members.id, r.referrerId)).limit(1);
  if (!target) throw notFound("That member isn't available.");
  const name = target.m.name || "This member";

  if (r.kind === "referral") {
    if (!r.company) throw badRequest("Which company do you want a referral at?");
    if (!target.p.canReferAt.some((c) => sameCompany(c, r.company))) throw badRequest(`${name} doesn't refer at ${r.company}.`);
    const [cv] = await db.select({ id: resumes.id }).from(resumes).where(eq(resumes.memberId, requesterId)).limit(1);
    if (!cv) throw badRequest("Upload your resume first, so the referrer can see it.");
  } else if (!target.p.helpTopics.length) {
    throw badRequest(`${name} isn't offering guidance right now.`);
  }

  const open = await db
    .select({ id: referralRequests.id, referrerId: referralRequests.referrerId, company: referralRequests.company })
    .from(referralRequests)
    .where(and(eq(referralRequests.requesterId, requesterId), eq(referralRequests.status, "pending")));
  if (open.some((o) => o.referrerId === r.referrerId && (r.kind === "guidance" || sameCompany(o.company, r.company)))) {
    throw badRequest(`You already have a request waiting with ${name}.`);
  }
  if (open.length >= MAX_OPEN_REQUESTS) {
    throw badRequest(`You have ${MAX_OPEN_REQUESTS} requests waiting. Cancel one or wait for a reply before sending another.`);
  }
  const used = (await usedSlots([r.referrerId])).get(r.referrerId) ?? 0;
  if (used >= target.p.referralCapacity) throw badRequest(`${name} has no free slots this week. Try another member or come back next week.`);

  // The job on the requester's board, if they have one for this post.
  let jobId = r.jobId ?? null;
  if (!jobId && r.postId) {
    const [j] = await db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.memberId, requesterId), eq(jobs.sourcePostId, r.postId))).limit(1);
    jobId = j?.id ?? null;
  }
  if (jobId) {
    const [own] = await db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.memberId, requesterId))).limit(1);
    if (!own) jobId = null;
  }
  let postId = r.postId ?? null;
  if (postId) {
    const [p] = await db.select({ id: posts.id }).from(posts).where(eq(posts.id, postId)).limit(1);
    if (!p) postId = null;
  }

  const [row] = await db
    .insert(referralRequests)
    .values({
      requesterId,
      referrerId: r.referrerId,
      kind: r.kind,
      postId,
      jobId,
      company: r.company.slice(0, 120),
      role: r.role.slice(0, 160),
      applyLink: r.applyLink.slice(0, 500),
      topic: r.topic.slice(0, 60),
      note: r.note.slice(0, 1200),
      expiresAt: new Date(Date.now() + REQUEST_DAYS * 24 * 3600_000),
    })
    .returning({ id: referralRequests.id });

  const [me] = await db.select({ name: members.name }).from(members).where(eq(members.id, requesterId)).limit(1);
  const who = me?.name || "A VDSA member";
  await notify([r.referrerId], {
    kind: "referral_request",
    title: r.kind === "referral" ? `${who} asked for a referral at ${r.company}` : `${who} asked for guidance${r.topic ? ` on ${r.topic}` : ""}`,
    body: r.kind === "referral" ? `${r.role || "A role"}. Reply within ${REQUEST_DAYS} days.` : `Reply within ${REQUEST_DAYS} days.`,
    href: "/reach-out?tab=requests",
  });
  if (r.kind === "referral") await noteOnJob(requesterId, jobId, `Referral requested · ${target.m.name}`);
  await db.insert(events).values({ memberId: requesterId, type: "referral_requested", data: { kind: r.kind, company: r.company, referrerId: r.referrerId } });
  return row;
}

type Action = "accept" | "decline" | "referred" | "cancel";

export async function respond(memberId: string, id: string, action: Action, note = ""): Promise<void> {
  await expireOld();
  const db = await getDb();
  const [req] = await db.select().from(referralRequests).where(eq(referralRequests.id, id)).limit(1);
  if (!req || (req.referrerId !== memberId && req.requesterId !== memberId)) throw notFound("That request doesn't exist.");

  const isReferrer = req.referrerId === memberId;
  const next: Record<Action, { from: RequestStatus[]; to: RequestStatus; by: "referrer" | "requester" }> = {
    accept: { from: ["pending"], to: "accepted", by: "referrer" },
    decline: { from: ["pending", "accepted"], to: "declined", by: "referrer" },
    referred: { from: ["pending", "accepted"], to: "referred", by: "referrer" },
    cancel: { from: ["pending", "accepted"], to: "cancelled", by: "requester" },
  };
  const step = next[action];
  if ((step.by === "referrer") !== isReferrer) throw new HttpError(403, "You can't do that on this request.");
  if (!step.from.includes(req.status as RequestStatus)) {
    throw badRequest(req.status === "expired" ? "This request has expired." : `This request is already ${req.status}.`);
  }

  await db
    .update(referralRequests)
    .set({ status: step.to, responseNote: isReferrer && note ? note.slice(0, 600) : req.responseNote, respondedAt: new Date() })
    .where(eq(referralRequests.id, id));

  const [referrer] = await db.select({ name: members.name }).from(members).where(eq(members.id, req.referrerId)).limit(1);
  const name = referrer?.name || "The member";
  const what = req.kind === "referral" ? `referral at ${req.company}` : "guidance request";
  if (action === "accept") {
    await notify([req.requesterId], { kind: "referral_update", title: `${name} accepted your ${what}`, body: "Their contact details are now on the request.", href: "/reach-out?tab=requests" });
    if (req.kind === "referral") await noteOnJob(req.requesterId, req.jobId, `Referral accepted · ${name}`);
  } else if (action === "referred") {
    await notify([req.requesterId], { kind: "referral_update", title: `${name} referred you at ${req.company}`, body: "Watch your email for the company's next step.", href: "/reach-out?tab=requests" });
    await noteOnJob(req.requesterId, req.jobId, `Referred by ${name}`);
  } else if (action === "decline") {
    await notify([req.requesterId], { kind: "referral_update", title: `${name} can't help with this ${what}`, body: note || "Try another member: there's often more than one person who can help.", href: "/reach-out" });
    if (req.kind === "referral") await noteOnJob(req.requesterId, req.jobId, `Referral declined · ${name}`);
  }
  await db.insert(events).values({ memberId, type: `referral_${step.to}`, data: { requestId: id, kind: req.kind } });
}

/** The member's sent and received requests, with contact details once accepted. */
export async function listRequests(memberId: string): Promise<{ incoming: ReachRequest[]; outgoing: ReachRequest[]; openCount: number }> {
  await expireOld();
  const db = await getDb();
  const rows = await db
    .select()
    .from(referralRequests)
    .where(or(eq(referralRequests.referrerId, memberId), eq(referralRequests.requesterId, memberId)))
    .orderBy(desc(referralRequests.createdAt))
    .limit(200);
  const otherIds = [...new Set(rows.map((r) => (r.referrerId === memberId ? r.requesterId : r.referrerId)))];
  const people = otherIds.length
    ? await db.select({ m: members, p: profiles }).from(members).innerJoin(profiles, eq(profiles.memberId, members.id)).where(inArray(members.id, otherIds))
    : [];
  const byId = new Map(people.map((x) => [x.m.id, x]));
  const withResume = new Set(
    otherIds.length ? (await db.select({ id: resumes.memberId }).from(resumes).where(inArray(resumes.memberId, otherIds))).map((r) => r.id) : [],
  );

  const shape = (r: ReferralRow, incoming: boolean): ReachRequest => {
    const otherId = incoming ? r.requesterId : r.referrerId;
    const o = byId.get(otherId);
    const open = r.status === "accepted" || r.status === "referred";
    return {
      id: r.id,
      kind: r.kind as RequestKind,
      status: r.status as RequestStatus,
      company: r.company,
      role: r.role,
      applyLink: r.applyLink,
      topic: r.topic,
      note: r.note,
      responseNote: r.responseNote,
      jobId: incoming ? "" : (r.jobId ?? ""),
      postId: r.postId ?? "",
      createdAt: r.createdAt.toISOString(),
      respondedAt: r.respondedAt?.toISOString() ?? "",
      expiresAt: r.expiresAt.toISOString(),
      other: { id: otherId, name: o?.m.name || "VDSA member", headline: o ? o.p.headline || [o.p.currentRole, o.p.currentCompany].filter(Boolean).join(" at ") : "" },
      contact:
        open && o
          ? {
              email: o.m.email,
              phone: o.m.phone,
              linkedin: o.p.linkedin,
              whatsapp: whatsappLink(o.m.phone, `Hi ${o.m.name.split(" ")[0] || ""}, this is about the ${r.kind === "referral" ? `referral at ${r.company}` : "guidance"} on VDSA Jobs.`),
            }
          : null,
      hasResume: incoming && withResume.has(r.requesterId),
    };
  };
  const incoming = rows.filter((r) => r.referrerId === memberId).map((r) => shape(r, true));
  const outgoing = rows.filter((r) => r.requesterId === memberId).map((r) => shape(r, false));
  return { incoming, outgoing, openCount: outgoing.filter((r) => r.status === "pending").length };
}

/** The requester's resume, for the member they asked for a referral (while the request is live). */
export async function requesterResumeOwner(memberId: string, requestId: string): Promise<string> {
  const db = await getDb();
  const [r] = await db.select().from(referralRequests).where(eq(referralRequests.id, requestId)).limit(1);
  if (!r || r.referrerId !== memberId || !["pending", "accepted", "referred"].includes(r.status)) throw notFound();
  return r.requesterId;
}
