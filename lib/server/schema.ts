/**
 * Database schema (Postgres). One schema runs on both:
 *  - PGlite locally (no setup; data in `.data/pglite`), and
 *  - Neon in production (set DATABASE_URL).
 *
 * Change a table here, then run `npm run db:generate` to write a new SQL migration into `drizzle/`.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { CompileDiagnostic, SyncTexMap, VersionManifest } from "../latex/types";
import type { PostRequirements } from "../match";
import type { ParsedResume } from "../resumeParse";
import type { ResumeDoc } from "../resumeDoc";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
const id = () => uuid("id").primaryKey().defaultRandom();
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const textArray = (name: string) => text(name).array().notNull().default(sql`'{}'::text[]`);

// ---------------------------------------------------------------------------
// People

export const members = pgTable(
  "members",
  {
    id: id(),
    email: text("email").notNull(),
    name: text("name").notNull().default(""),
    phone: text("phone").notNull().default(""),
    /** "member" | "admin" */
    role: text("role").notNull().default("member"),
    /** Set once Firebase sign-in is connected. */
    firebaseUid: text("firebase_uid"),
    onboardedAt: timestamp("onboarded_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [uniqueIndex("members_email_key").on(sql`lower(${t.email})`), uniqueIndex("members_firebase_uid_key").on(t.firebaseUid)],
);

export const profiles = pgTable("profiles", {
  memberId: uuid("member_id")
    .primaryKey()
    .references(() => members.id, { onDelete: "cascade" }),
  /** "student" | "working" | "break" */
  status: text("status").notNull().default("student"),
  yearsExperience: real("years_experience").notNull().default(0),
  currentCompany: text("current_company").notNull().default(""),
  currentRole: text("current_role").notNull().default(""),
  batch: text("batch").notNull().default(""),
  headline: text("headline").notNull().default(""),
  targetRoles: textArray("target_roles"),
  locations: textArray("locations"),
  openToRemote: boolean("open_to_remote").notNull().default(true),
  linkedin: text("linkedin").notNull().default(""),
  github: text("github").notNull().default(""),
  portfolio: text("portfolio").notNull().default(""),
  /** Companies where this member can refer others. */
  canReferAt: textArray("can_refer_at"),
  /** Topics this member can help with (DSA, system design, mock interviews, …). */
  helpTopics: textArray("help_topics"),
  /** Most referral requests this member will take per week. */
  referralCapacity: integer("referral_capacity").notNull().default(3),
  goal: integer("goal").notNull().default(50),
  /** First day (YYYY-MM-DD) of the first 30-day sprint. */
  sprintStart: text("sprint_start").notNull().default(""),
  feedSeenAt: timestamp("feed_seen_at", { withTimezone: true }),
  updatedAt: updated(),
});

/** Skills on a member's profile, by canonical name (see lib/skills.ts). */
export const memberSkills = pgTable(
  "member_skills",
  {
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    skill: text("skill").notNull(),
    /** "resume" | "manual" | "tailor" */
    source: text("source").notNull().default("manual"),
    /** "confirmed" (on profile) | "suggested" (found, not yet confirmed) | "learning" ("Not yet": learn next) */
    state: text("state").notNull().default("confirmed"),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.skill] })],
);

/**
 * The VDSA member list. When REQUIRE_MEMBER_LIST=true only these emails can sign in.
 * Admins add people from the Admin page (paste a list), so the app stays limited to VDSA members.
 */
export const allowedMembers = pgTable(
  "allowed_members",
  {
    email: text("email").notNull(),
    name: text("name").notNull().default(""),
    phone: text("phone").notNull().default(""),
    batch: text("batch").notNull().default(""),
    createdAt: created(),
  },
  (t) => [uniqueIndex("allowed_members_email_key").on(sql`lower(${t.email})`)],
);

// ---------------------------------------------------------------------------
// Resumes

/** An uploaded resume and what was read from it. */
export const resumes = pgTable(
  "resumes",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    size: integer("size").notNull(),
    text: text("text").notNull().default(""),
    /** "pending" | "done" | "failed" */
    parseStatus: text("parse_status").notNull().default("pending"),
    parseError: text("parse_error").notNull().default(""),
    /** "ai" | "keywords" */
    parser: text("parser").notNull().default(""),
    parsed: jsonb("parsed").$type<ParsedResume>(),
    createdAt: created(),
  },
  (t) => [index("resumes_member_idx").on(t.memberId)],
);

/** The PDF bytes, kept apart from `resumes` so listing resumes never loads files. Swap for object storage later. */
export const resumeFiles = pgTable("resume_files", {
  resumeId: uuid("resume_id")
    .primaryKey()
    .references(() => resumes.id, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
});

/** Resume builder documents / Overleaf-style LaTeX projects. */
export const resumeDocs = pgTable(
  "resume_docs",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("My resume"),
    isBase: boolean("is_base").notNull().default(false),
    /** The feed post this version was tailored for. */
    postId: uuid("post_id").references(() => posts.id, { onDelete: "set null" }),
    /** Legacy structured resume JSON (kept for backward compatibility & lazy main.tex seeding). */
    content: jsonb("content").$type<ResumeDoc>().notNull(),
    /** "latex" | "structured" */
    mode: text("mode").notNull().default("latex"),
    /** "tectonic" | "xelatex" | "pdflatex" */
    compiler: text("compiler").notNull().default("tectonic"),
    mainFilePath: text("main_file_path").notNull().default("main.tex"),
    autoCompile: boolean("auto_compile").notNull().default(true),
    /** Monotonic integer revision bumped on every file/meta mutation. */
    currentRev: integer("current_rev").notNull().default(1),
    lastCompileId: uuid("last_compile_id"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("resume_docs_member_idx").on(t.memberId)],
);

/** Project file tree nodes (folders & editable text or binary asset files). */
export const resumeProjectFiles = pgTable(
  "resume_project_files",
  {
    id: id(),
    docId: uuid("doc_id")
      .notNull()
      .references(() => resumeDocs.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    /** "file" | "folder" */
    kind: text("kind").notNull().default("file"),
    mimeType: text("mime_type").notNull().default("text/x-tex"),
    textContent: text("text_content"),
    isBinary: boolean("is_binary").notNull().default(false),
    sizeBytes: integer("size_bytes").notNull().default(0),
    rev: integer("rev").notNull().default(1),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("resume_project_files_doc_path_key").on(t.docId, t.path),
    index("resume_project_files_doc_idx").on(t.docId),
  ],
);

/** Binary asset bytes kept apart so listing the file tree never loads blobs. */
export const resumeProjectBlobs = pgTable("resume_project_blobs", {
  fileId: uuid("file_id")
    .primaryKey()
    .references(() => resumeProjectFiles.id, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
});

/** Compile runs, diagnostics, SyncTeX mapping & cached PDF output. */
export const resumeCompiles = pgTable(
  "resume_compiles",
  {
    id: id(),
    docId: uuid("doc_id")
      .notNull()
      .references(() => resumeDocs.id, { onDelete: "cascade" }),
    sourceRev: integer("source_rev").notNull(),
    compiler: text("compiler").notNull().default("tectonic"),
    /** "queued" | "running" | "succeeded" | "failed" | "cancelled" */
    status: text("status").notNull().default("queued"),
    durationMs: integer("duration_ms"),
    errorCount: integer("error_count").notNull().default(0),
    warningCount: integer("warning_count").notNull().default(0),
    diagnostics: jsonb("diagnostics").$type<CompileDiagnostic[]>().notNull().default(sql`'[]'::jsonb`),
    log: text("log").notNull().default(""),
    synctex: jsonb("synctex").$type<SyncTexMap | null>(),
    pdfData: bytea("pdf_data"),
    pdfSizeBytes: integer("pdf_size_bytes"),
    createdAt: created(),
  },
  (t) => [index("resume_compiles_doc_created_idx").on(t.docId, t.createdAt)],
);

/** Immutable version history snapshots for the History panel. */
export const resumeVersions = pgTable(
  "resume_versions",
  {
    id: id(),
    docId: uuid("doc_id")
      .notNull()
      .references(() => resumeDocs.id, { onDelete: "cascade" }),
    label: text("label").notNull().default(""),
    /** "manual" | "auto" | "pre_restore" | "import" */
    reason: text("reason").notNull().default("auto"),
    sourceRev: integer("source_rev").notNull(),
    manifest: jsonb("manifest").$type<VersionManifest>().notNull(),
    createdAt: created(),
  },
  (t) => [index("resume_versions_doc_created_idx").on(t.docId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Jobs

/** Posts the admins publish to everyone's feed. */
export const posts = pgTable(
  "posts",
  {
    id: id(),
    company: text("company").notNull(),
    role: text("role").notNull().default(""),
    location: text("location").notNull().default(""),
    experienceRequired: text("experience_required").notNull().default(""),
    salaryRange: text("salary_range").notNull().default(""),
    applyLink: text("apply_link").notNull().default(""),
    jd: text("jd").notNull().default(""),
    /** What the post asks for, read from the role and description (skills, experience, location). */
    requirements: jsonb("requirements").$type<PostRequirements>(),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull().defaultNow(),
    postedBy: uuid("posted_by").references(() => members.id, { onDelete: "set null" }),
    postedByName: text("posted_by_name").notNull().default(""),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("posts_posted_at_idx").on(t.postedAt)],
);

/** A member's board: one row per job they track. */
export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    /** "saved" | "applied" | "interviewing" | "offer" | "closed" */
    status: text("status").notNull().default("saved"),
    position: integer("position").notNull().default(0),
    company: text("company").notNull(),
    role: text("role").notNull().default(""),
    location: text("location").notNull().default(""),
    experienceRequired: text("experience_required").notNull().default(""),
    salaryRange: text("salary_range").notNull().default(""),
    applyLink: text("apply_link").notNull().default(""),
    expectedCtc: text("expected_ctc").notNull().default(""),
    appliedOn: text("applied_on").notNull().default(""),
    referral: text("referral").notNull().default(""),
    nextFollowUp: text("next_follow_up").notNull().default(""),
    jd: text("jd").notNull().default(""),
    notes: text("notes").notNull().default(""),
    sourcePostId: uuid("source_post_id").references(() => posts.id, { onDelete: "set null" }),
    resumeDocId: uuid("resume_doc_id").references(() => resumeDocs.id, { onDelete: "set null" }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("jobs_member_idx").on(t.memberId, t.status, t.position), index("jobs_source_post_idx").on(t.sourcePostId)],
);

// ---------------------------------------------------------------------------
// Community

export const referralRequests = pgTable(
  "referral_requests",
  {
    id: id(),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    referrerId: uuid("referrer_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    /** "referral" | "guidance" */
    kind: text("kind").notNull().default("referral"),
    postId: uuid("post_id").references(() => posts.id, { onDelete: "set null" }),
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
    company: text("company").notNull().default(""),
    role: text("role").notNull().default(""),
    applyLink: text("apply_link").notNull().default(""),
    topic: text("topic").notNull().default(""),
    note: text("note").notNull().default(""),
    /** "pending" | "accepted" | "declined" | "referred" | "expired" | "cancelled" */
    status: text("status").notNull().default("pending"),
    responseNote: text("response_note").notNull().default(""),
    createdAt: created(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("referral_requests_referrer_idx").on(t.referrerId, t.status), index("referral_requests_requester_idx").on(t.requesterId, t.status)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    /** "nudge" | "referral_request" | "referral_update" | "match" | "system" */
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    href: text("href").notNull().default(""),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [index("notifications_member_idx").on(t.memberId, t.createdAt)],
);

/** Activity log for the admin impact dashboard (sign-ins, applications, tailoring, referrals). */
export const events = pgTable(
  "events",
  {
    id: id(),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    createdAt: created(),
  },
  (t) => [index("events_type_idx").on(t.type, t.createdAt), index("events_member_idx").on(t.memberId, t.createdAt)],
);

export type MemberRow = typeof members.$inferSelect;
export type ProfileRow = typeof profiles.$inferSelect;
export type PostRow = typeof posts.$inferSelect;
export type JobRow = typeof jobs.$inferSelect;
export type ReferralRow = typeof referralRequests.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
export type ResumeRow = typeof resumes.$inferSelect;
export type ResumeDocRow = typeof resumeDocs.$inferSelect;
