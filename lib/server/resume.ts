import "server-only";
/** Resume upload and reading, plus the resume builder's documents. */
import { and, desc, eq, ne } from "drizzle-orm";
import { emptyDoc, sanitizeDoc, type ResumeDoc } from "../resumeDoc";
import { docFromParsed, parseResumeText, type ParsedResume } from "../resumeParse";
import { aiReadResume } from "./ai";
import { getDb } from "./db";
import { HttpError, notFound } from "./http";
import { getProfile, suggestSkills } from "./profile";
import { events, profiles, members, resumeDocs, resumeFiles, resumes } from "./schema";

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

export interface ResumeInfo {
  id: string;
  fileName: string;
  size: number;
  parser: string;
  parseStatus: string;
  parsed: ParsedResume | null;
  uploadedAt: string;
}

export async function getResume(memberId: string): Promise<ResumeInfo | null> {
  const db = await getDb();
  const [r] = await db.select().from(resumes).where(eq(resumes.memberId, memberId)).orderBy(desc(resumes.createdAt)).limit(1);
  if (!r) return null;
  return { id: r.id, fileName: r.fileName, size: r.size, parser: r.parser, parseStatus: r.parseStatus, parsed: r.parsed ?? null, uploadedAt: r.createdAt.toISOString() };
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return text.replace(/\u0000/g, "").trim();
}

/**
 * Save a PDF resume, read it (Claude when configured, keywords otherwise), suggest its skills for
 * the member to confirm, fill empty profile fields, and start a base resume in the builder.
 */
export async function uploadResume(memberId: string, file: File): Promise<ResumeInfo> {
  if (file.size === 0) throw new HttpError(400, "That file is empty.");
  if (file.size > MAX_RESUME_BYTES) throw new HttpError(400, "Please upload a PDF under 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = Buffer.from(bytes.slice(0, 5)).toString("latin1");
  if (header !== "%PDF-") throw new HttpError(400, "Please upload your resume as a PDF.");

  let text = "";
  try {
    text = await pdfText(bytes);
  } catch {
    throw new HttpError(400, "Couldn't open that PDF. Try exporting it again from Word or Google Docs.");
  }
  if (text.length < 50) {
    throw new HttpError(400, "This PDF has no readable text (it may be a scanned image). Export it as a text PDF and try again.");
  }

  const fallback = parseResumeText(text);
  const { parsed, parser } = await aiReadResume(text, fallback);

  const db = await getDb();
  const fileName = (file.name || "resume.pdf").replace(/[^\w.\- ()]/g, "_").slice(0, 120);
  await db.transaction(async (tx) => {
    // Keep only the latest upload.
    await tx.delete(resumes).where(eq(resumes.memberId, memberId));
    const [r] = await tx.insert(resumes).values({ memberId, fileName, size: file.size, text: text.slice(0, 100_000), parseStatus: "done", parser, parsed }).returning();
    await tx.insert(resumeFiles).values({ resumeId: r.id, data: Buffer.from(bytes) });
  });

  // Fill in only what the member hasn't set.
  const profile = await getProfile(memberId);
  const fill: Partial<typeof profiles.$inferInsert> = {};
  if (!profile.headline && parsed.headline) fill.headline = parsed.headline;
  if (!profile.yearsExperience && parsed.yearsExperience) fill.yearsExperience = parsed.yearsExperience;
  if (!profile.linkedin && parsed.links.linkedin) fill.linkedin = parsed.links.linkedin.startsWith("http") ? parsed.links.linkedin : `https://${parsed.links.linkedin}`;
  if (!profile.github && parsed.links.github) fill.github = parsed.links.github.startsWith("http") ? parsed.links.github : `https://${parsed.links.github}`;
  if (Object.keys(fill).length) await db.update(profiles).set(fill).where(eq(profiles.memberId, memberId));
  if (!profile.phone && parsed.phone) await db.update(members).set({ phone: parsed.phone.slice(0, 30) }).where(eq(members.id, memberId));

  const have = new Set(profile.skills.map((s) => s.toLowerCase()));
  await suggestSkills(memberId, parsed.skills.filter((s) => !have.has(s.toLowerCase())));

  const [base] = await db.select({ id: resumeDocs.id }).from(resumeDocs).where(and(eq(resumeDocs.memberId, memberId), eq(resumeDocs.isBase, true))).limit(1);
  if (!base) await db.insert(resumeDocs).values({ memberId, title: "My resume", isBase: true, content: docFromParsed(parsed) });

  await db.insert(events).values({ memberId, type: "resume_uploaded", data: { parser } });
  return (await getResume(memberId))!;
}

export async function resumeFile(memberId: string): Promise<{ name: string; data: Buffer } | null> {
  const db = await getDb();
  const [r] = await db
    .select({ name: resumes.fileName, data: resumeFiles.data })
    .from(resumes)
    .innerJoin(resumeFiles, eq(resumeFiles.resumeId, resumes.id))
    .where(eq(resumes.memberId, memberId))
    .orderBy(desc(resumes.createdAt))
    .limit(1);
  return r ?? null;
}

// ---------------------------------------------------------------------------
// Builder documents

export interface ResumeDocSummary {
  id: string;
  title: string;
  isBase: boolean;
  postId: string;
  updatedAt: string;
}

export interface ResumeDocFull extends ResumeDocSummary {
  content: ResumeDoc;
}

const summary = (r: typeof resumeDocs.$inferSelect): ResumeDocSummary => ({ id: r.id, title: r.title, isBase: r.isBase, postId: r.postId ?? "", updatedAt: r.updatedAt.toISOString() });

export async function listDocs(memberId: string): Promise<ResumeDocSummary[]> {
  const db = await getDb();
  const rows = await db.select().from(resumeDocs).where(eq(resumeDocs.memberId, memberId)).orderBy(desc(resumeDocs.isBase), desc(resumeDocs.updatedAt)).limit(50);
  return rows.map(summary);
}

export async function getDoc(memberId: string, id: string): Promise<ResumeDocFull> {
  const db = await getDb();
  const [r] = await db.select().from(resumeDocs).where(and(eq(resumeDocs.id, id), eq(resumeDocs.memberId, memberId))).limit(1);
  if (!r) throw notFound("That resume doesn't exist.");
  return { ...summary(r), content: sanitizeDoc(r.content) };
}

/** A new document: a copy of `from` (or the base resume), tailored for `postId` when given. */
export async function createDoc(memberId: string, opts: { from?: string; postId?: string; title?: string }): Promise<ResumeDocFull> {
  const db = await getDb();
  const count = (await db.select({ id: resumeDocs.id }).from(resumeDocs).where(eq(resumeDocs.memberId, memberId))).length;
  if (count >= 50) throw new HttpError(400, "You have 50 resume versions. Delete a few old ones first.");
  let content: ResumeDoc | null = null;
  if (opts.from) content = (await getDoc(memberId, opts.from)).content;
  if (!content) {
    const [base] = await db.select().from(resumeDocs).where(and(eq(resumeDocs.memberId, memberId), eq(resumeDocs.isBase, true))).limit(1);
    if (base) content = sanitizeDoc(base.content);
  }
  if (!content) {
    const r = await getResume(memberId);
    content = r?.parsed ? docFromParsed(r.parsed) : emptyDoc();
  }
  const body: ResumeDoc = content;
  const hasBase = count > 0 && !!(await db.select({ id: resumeDocs.id }).from(resumeDocs).where(and(eq(resumeDocs.memberId, memberId), eq(resumeDocs.isBase, true))).limit(1))[0];
  const [row] = await db
    .insert(resumeDocs)
    .values({ memberId, title: (opts.title ?? "").trim().slice(0, 80) || (hasBase ? "Resume copy" : "My resume"), isBase: !hasBase, postId: opts.postId || null, content: body })
    .returning();
  if (opts.postId) await db.insert(events).values({ memberId, type: "resume_tailored", data: { postId: opts.postId, docId: row.id } });
  return { ...summary(row), content: sanitizeDoc(row.content) };
}

export async function saveDoc(memberId: string, id: string, patch: { title?: unknown; content?: unknown; isBase?: unknown }): Promise<ResumeDocSummary> {
  const db = await getDb();
  await getDoc(memberId, id);
  const set: Partial<typeof resumeDocs.$inferInsert> = { updatedAt: new Date() };
  if (typeof patch.title === "string" && patch.title.trim()) set.title = patch.title.trim().slice(0, 80);
  if (patch.content !== undefined) set.content = sanitizeDoc(patch.content);
  if (patch.isBase === true) {
    await db.update(resumeDocs).set({ isBase: false }).where(and(eq(resumeDocs.memberId, memberId), ne(resumeDocs.id, id)));
    set.isBase = true;
  }
  const [row] = await db.update(resumeDocs).set(set).where(and(eq(resumeDocs.id, id), eq(resumeDocs.memberId, memberId))).returning();
  return summary(row);
}

export async function deleteDoc(memberId: string, id: string) {
  const db = await getDb();
  const doc = await getDoc(memberId, id);
  if (doc.isBase) throw new HttpError(400, "This is your main resume. Make another version the main one before deleting it.");
  await db.delete(resumeDocs).where(and(eq(resumeDocs.id, id), eq(resumeDocs.memberId, memberId)));
}
