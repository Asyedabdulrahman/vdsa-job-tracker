import "server-only";
/**
 * A member's board in the database. Every change loads the member's jobs, runs the same pure
 * operation the browser used (lib/jobOps.ts), and writes back only the rows that changed, in one
 * transaction. Boards are small (tens to a few hundred jobs), so this stays fast and simple.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { normalize, type Clock } from "../jobOps";
import { STATUSES, type Job, type Status } from "../types";
import { getDb, type DB } from "./db";
import { isIsoDay } from "./http";
import { events, jobs, posts, resumeDocs, type JobRow } from "./schema";

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export function rowToJob(r: JobRow): Job {
  return {
    id: r.id,
    status: (STATUSES as readonly string[]).includes(r.status) ? (r.status as Status) : "saved",
    position: r.position,
    company: r.company,
    role: r.role,
    location: r.location,
    experience_required: r.experienceRequired,
    salary_range: r.salaryRange,
    apply_link: r.applyLink,
    expected_ctc: r.expectedCtc,
    applied_on: r.appliedOn,
    referral: r.referral,
    next_follow_up: r.nextFollowUp,
    jd: r.jd,
    notes: r.notes,
    source_post_id: r.sourcePostId ?? "",
    resume_doc_id: r.resumeDocId ?? "",
    created_at: r.createdAt.toISOString(),
    updated_at: r.updatedAt.toISOString(),
  };
}

export function jobToRow(j: Job, memberId: string): typeof jobs.$inferInsert {
  return {
    id: j.id,
    memberId,
    status: j.status,
    position: j.position,
    company: j.company,
    role: j.role,
    location: j.location,
    experienceRequired: j.experience_required,
    salaryRange: j.salary_range,
    applyLink: j.apply_link,
    expectedCtc: j.expected_ctc,
    appliedOn: j.applied_on,
    referral: j.referral,
    nextFollowUp: j.next_follow_up,
    jd: j.jd,
    notes: j.notes,
    sourcePostId: isUuid(j.source_post_id) ? j.source_post_id : null,
    resumeDocId: isUuid(j.resume_doc_id) ? j.resume_doc_id : null,
    createdAt: new Date(j.created_at),
    updatedAt: new Date(j.updated_at),
  };
}

/** The member's local date when the browser sent one, else today in India. */
export function serverClock(today?: unknown): Clock {
  const fallback = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return { today: isIsoDay(today) ? today : fallback, nowIso: new Date().toISOString(), newId: randomUUID };
}

export async function listJobs(memberId: string, db?: DB | Tx): Promise<Job[]> {
  const d = db ?? (await getDb());
  const rows = await d.select().from(jobs).where(eq(jobs.memberId, memberId));
  return normalize(rows.map(rowToJob));
}

const same = (a: Job, b: Job) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Change a member's board: `fn` gets the current jobs and returns the new list plus a result.
 * Applications (a job that gains an applied date) are logged for the impact dashboard.
 */
export async function changeBoard<T>(memberId: string, fn: (current: Job[]) => { jobs: Job[]; result: T }): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const before = await listJobs(memberId, tx);
    const { jobs: after, result } = fn(before);
    const old = new Map(before.map((j) => [j.id, j]));
    const keep = new Set(after.map((j) => j.id));

    const removed = before.filter((j) => !keep.has(j.id)).map((j) => j.id);
    if (removed.length) await tx.delete(jobs).where(and(eq(jobs.memberId, memberId), inArray(jobs.id, removed)));

    const inserts = after.filter((j) => !old.has(j.id));
    if (inserts.length) {
      const candidatePostIds = [...new Set(inserts.map((j) => j.source_post_id).filter(isUuid))];
      const existingPosts = candidatePostIds.length
        ? new Set((await tx.select({ id: posts.id }).from(posts).where(inArray(posts.id, candidatePostIds))).map((p) => p.id))
        : new Set<string>();
      const candidateDocIds = [...new Set(inserts.map((j) => j.resume_doc_id).filter(isUuid))];
      const existingDocs = candidateDocIds.length
        ? new Set((await tx.select({ id: resumeDocs.id }).from(resumeDocs).where(inArray(resumeDocs.id, candidateDocIds))).map((d) => d.id))
        : new Set<string>();
      await tx.insert(jobs).values(
        inserts.map((j) => {
          const row = jobToRow(j, memberId);
          if (row.sourcePostId && !existingPosts.has(row.sourcePostId)) row.sourcePostId = null;
          if (row.resumeDocId && !existingDocs.has(row.resumeDocId)) row.resumeDocId = null;
          return row;
        }),
      );
    }

    const applied: Job[] = inserts.filter((j) => j.applied_on && j.status !== "saved");
    for (const j of after) {
      const prev = old.get(j.id);
      if (!prev || same(prev, j)) continue;
      const values = jobToRow(j, memberId);
      delete values.id;
      delete values.createdAt;
      await tx.update(jobs).set(values).where(and(eq(jobs.id, j.id), eq(jobs.memberId, memberId)));
      if (!prev.applied_on && j.applied_on) applied.push(j);
    }
    if (applied.length) {
      await tx.insert(events).values(
        applied.map((j) => ({ memberId, type: "applied", data: { jobId: j.id, postId: j.source_post_id || null, company: j.company, day: j.applied_on } })),
      );
    }
    return result;
  });
}
