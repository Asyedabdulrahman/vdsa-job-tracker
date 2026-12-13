import "server-only";
/** The shared job feed in the database. Admins publish, edit and delete; members read. */
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { FeedPost, NewPost, PostPatch } from "../feed";
import { extractRequirements, type PostRequirements } from "../match";
import { aiReadPost } from "./ai";
import { jobToRow, listJobs, rowToJob } from "./boards";
import { getDb } from "./db";
import { HttpError, notFound } from "./http";
import type { Me } from "./session";
import { events, jobs, posts, type PostRow } from "./schema";

export function rowToPost(r: PostRow): FeedPost & { requirements: PostRequirements | null } {
  return {
    id: r.id,
    company: r.company,
    role: r.role,
    location: r.location,
    experience_required: r.experienceRequired,
    salary_range: r.salaryRange,
    apply_link: r.applyLink,
    jd: r.jd,
    posted_at: r.postedAt.toISOString(),
    posted_by: r.postedByName,
    deleted_at: r.deletedAt ? r.deletedAt.toISOString() : "",
    requirements: r.requirements ?? null,
  };
}

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function cleanPost(p: Partial<NewPost>) {
  return {
    company: clip(p.company, 200),
    role: clip(p.role, 200),
    location: clip(p.location, 200),
    experienceRequired: clip(p.experience_required, 100),
    salaryRange: clip(p.salary_range, 100),
    applyLink: clip(p.apply_link, 1000),
    jd: clip(p.jd, 20_000),
  };
}

const forRequirements = (c: ReturnType<typeof cleanPost>) => ({
  company: c.company,
  role: c.role,
  location: c.location,
  experience_required: c.experienceRequired,
  jd: c.jd,
});

/** Live posts, newest first. */
export async function listPosts(): Promise<ReturnType<typeof rowToPost>[]> {
  const db = await getDb();
  const rows = await db.select().from(posts).where(isNull(posts.deletedAt)).orderBy(desc(posts.postedAt)).limit(500);
  return rows.map(rowToPost);
}

export async function getPost(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
  if (!row) throw notFound("That job post no longer exists.");
  return row;
}

export async function publishPosts(items: NewPost[], me: Me) {
  const cleaned = items.map(cleanPost).filter((p) => p.company);
  if (!cleaned.length) throw new HttpError(400, "Nothing to publish: each job needs a company.");
  if (cleaned.length > 100) throw new HttpError(400, "Publish at most 100 jobs at a time.");
  const db = await getDb();
  const rows = await db
    .insert(posts)
    .values(cleaned.map((c) => ({ ...c, requirements: extractRequirements(forRequirements(c)), postedBy: me.id, postedByName: me.name || "VDSA Admin" })))
    .returning();
  await db.insert(events).values({ memberId: me.id, type: "posts_published", data: { count: rows.length } });
  // Read requirements with AI in the background; the keyword reading is already saved.
  void refineRequirements(rows.map((r) => r.id));
  return rows.map(rowToPost);
}

/** Re-read posts' requirements with Claude when it is configured. */
export async function refineRequirements(ids: string[]) {
  const db = await getDb();
  for (const id of ids) {
    try {
      const [row] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
      if (!row) continue;
      const c = cleanPost({ ...rowToPost(row) });
      const base = extractRequirements(forRequirements(c));
      const req = await aiReadPost(forRequirements(c), base);
      if (req.source === "ai") await db.update(posts).set({ requirements: req }).where(eq(posts.id, id));
    } catch (e) {
      console.warn("[posts] could not refine requirements", e);
    }
  }
}

export async function updatePost(id: string, patch: PostPatch) {
  const db = await getDb();
  const current = await getPost(id);
  const merged = cleanPost({ ...rowToPost(current), ...patch });
  if (!merged.company) throw new HttpError(400, "A job needs a company.");
  const [row] = await db
    .update(posts)
    .set({ ...merged, requirements: extractRequirements(forRequirements(merged)) })
    .where(eq(posts.id, id))
    .returning();
  void refineRequirements([id]);
  return rowToPost(row);
}

/**
 * Delete a post for everyone. Members who only saved it lose it from Saved; members who applied keep
 * their copy. The removed copies are kept in the event log so Undo can put them back.
 */
export async function deletePost(id: string, me: Me) {
  const db = await getDb();
  await getPost(id);
  return db.transaction(async (tx) => {
    const [row] = await tx.update(posts).set({ deletedAt: new Date() }).where(eq(posts.id, id)).returning();
    const savedCopies = await tx.select().from(jobs).where(and(eq(jobs.sourcePostId, id), eq(jobs.status, "saved")));
    if (savedCopies.length) await tx.delete(jobs).where(inArray(jobs.id, savedCopies.map((j) => j.id)));
    await tx.insert(events).values({
      memberId: me.id,
      type: "post_deleted",
      data: { postId: id, copies: savedCopies.map((j) => ({ memberId: j.memberId, job: rowToJob(j) })) },
    });
    return { post: rowToPost(row), removedCopies: savedCopies.length };
  });
}

/** Undo a delete: the post comes back, and so do the Saved copies it removed. */
export async function restorePost(id: string, me: Me) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx.update(posts).set({ deletedAt: null }).where(eq(posts.id, id)).returning();
    if (!row) throw notFound("That job post no longer exists.");
    const [log] = await tx
      .select()
      .from(events)
      .where(and(eq(events.type, "post_deleted"), sql`${events.data}->>'postId' = ${id}`))
      .orderBy(desc(events.createdAt))
      .limit(1);
    const copies = ((log?.data?.copies ?? []) as { memberId: string; job: ReturnType<typeof rowToJob> }[]).filter((c) => c?.job?.id);
    let restored = 0;
    for (const c of copies) {
      const board = await listJobs(c.memberId, tx);
      if (board.some((j) => j.id === c.job.id || j.source_post_id === id)) continue;
      // Back at the top of Saved.
      await tx.update(jobs).set({ position: sql`${jobs.position} + 1` }).where(and(eq(jobs.memberId, c.memberId), eq(jobs.status, "saved")));
      await tx.insert(jobs).values(jobToRow({ ...c.job, position: 0 }, c.memberId));
      restored++;
    }
    await tx.insert(events).values({ memberId: me.id, type: "post_restored", data: { postId: id, restored } });
    return rowToPost(row);
  });
}
