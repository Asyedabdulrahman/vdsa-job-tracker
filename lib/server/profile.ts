import "server-only";
/** Profiles, skills and per-member settings. */
import { and, eq, inArray, sql } from "drizzle-orm";
import { normalizeSkills } from "../skills";
import { HELP_TOPICS, type MemberStatus, type Profile, type ProfilePatch } from "../profile";
import { getDb } from "./db";
import { HttpError, str, strList } from "./http";
import { isAdminEmail, type Me } from "./session";
import { memberSkills, members, profiles, resumes, type ProfileRow } from "./schema";

const STATUSES: MemberStatus[] = ["student", "working", "break"];

async function ensureProfile(memberId: string): Promise<ProfileRow> {
  const db = await getDb();
  const [row] = await db.select().from(profiles).where(eq(profiles.memberId, memberId)).limit(1);
  if (row) return row;
  const [created] = await db.insert(profiles).values({ memberId }).onConflictDoNothing().returning();
  return created ?? (await db.select().from(profiles).where(eq(profiles.memberId, memberId)).limit(1))[0];
}

export async function getProfile(memberId: string): Promise<Profile> {
  const db = await getDb();
  const [m] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
  if (!m) throw new HttpError(401, "Please sign in.");
  const p = await ensureProfile(memberId);
  const skills = await db.select().from(memberSkills).where(eq(memberSkills.memberId, memberId));
  const [resume] = await db.select({ id: resumes.id }).from(resumes).where(eq(resumes.memberId, memberId)).limit(1);
  const by = (state: string) => skills.filter((s) => s.state === state).map((s) => s.skill).sort((a, b) => a.localeCompare(b));
  return {
    id: m.id,
    name: m.name,
    email: m.email,
    phone: m.phone,
    role: m.role === "admin" || isAdminEmail(m.email) ? "admin" : "member",
    status: (STATUSES as string[]).includes(p.status) ? (p.status as MemberStatus) : "student",
    yearsExperience: p.yearsExperience,
    currentCompany: p.currentCompany,
    currentRole: p.currentRole,
    batch: p.batch,
    headline: p.headline,
    targetRoles: p.targetRoles,
    locations: p.locations,
    openToRemote: p.openToRemote,
    linkedin: p.linkedin,
    github: p.github,
    portfolio: p.portfolio,
    canReferAt: p.canReferAt,
    helpTopics: p.helpTopics,
    referralCapacity: p.referralCapacity,
    skills: by("confirmed"),
    suggestedSkills: by("suggested"),
    learning: by("learning"),
    goal: p.goal,
    sprintStart: p.sprintStart,
    onboarded: !!m.onboardedAt,
    hasResume: !!resume,
  };
}

const url = (v: unknown) => {
  const s = str(v, 300);
  if (!s) return "";
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
};

/** Save profile fields. `finishOnboarding` marks the member as onboarded. */
export async function updateProfile(me: Me, patch: ProfilePatch & { finishOnboarding?: boolean }): Promise<Profile> {
  const db = await getDb();
  await ensureProfile(me.id);
  const has = (k: string) => Object.prototype.hasOwnProperty.call(patch, k);
  const memberSet: Partial<typeof members.$inferInsert> = {};
  if (has("name")) {
    const name = str(patch.name, 120);
    if (!name) throw new HttpError(400, "Please enter your name.");
    memberSet.name = name;
  }
  if (has("phone")) memberSet.phone = str(patch.phone, 30).replace(/[^\d+ -]/g, "");
  if (patch.finishOnboarding) memberSet.onboardedAt = new Date();
  if (Object.keys(memberSet).length) await db.update(members).set(memberSet).where(eq(members.id, me.id));

  const set: Partial<typeof profiles.$inferInsert> = { updatedAt: new Date() };
  if (has("status") && (STATUSES as unknown[]).includes(patch.status)) set.status = patch.status;
  if (has("yearsExperience")) {
    const y = Number(patch.yearsExperience);
    set.yearsExperience = Number.isFinite(y) ? Math.max(0, Math.min(40, Math.round(y * 10) / 10)) : 0;
  }
  if (has("currentCompany")) set.currentCompany = str(patch.currentCompany, 120);
  if (has("currentRole")) set.currentRole = str(patch.currentRole, 120);
  if (has("batch")) set.batch = str(patch.batch, 60);
  if (has("headline")) set.headline = str(patch.headline, 160);
  if (has("targetRoles")) set.targetRoles = strList(patch.targetRoles, 6, 60);
  if (has("locations")) set.locations = strList(patch.locations, 8, 60);
  if (has("openToRemote")) set.openToRemote = !!patch.openToRemote;
  if (has("linkedin")) set.linkedin = url(patch.linkedin);
  if (has("github")) set.github = url(patch.github);
  if (has("portfolio")) set.portfolio = url(patch.portfolio);
  if (has("canReferAt")) set.canReferAt = strList(patch.canReferAt, 5, 80);
  if (has("helpTopics")) set.helpTopics = strList(patch.helpTopics, 10, 40).filter((t) => (HELP_TOPICS as readonly string[]).includes(t));
  if (has("referralCapacity")) set.referralCapacity = Math.max(0, Math.min(20, Math.round(Number(patch.referralCapacity) || 0)));
  if (has("goal")) set.goal = Math.max(5, Math.min(300, Math.round(Number(patch.goal) || 50)));
  if (has("sprintStart") && /^\d{4}-\d{2}-\d{2}$/.test(String(patch.sprintStart))) set.sprintStart = String(patch.sprintStart);
  await db.update(profiles).set(set).where(eq(profiles.memberId, me.id));

  if (has("skills")) await setSkills(me.id, strList(patch.skills, 80, 60));
  return getProfile(me.id);
}

/** Replace the member's confirmed skills (suggested ones that were kept become confirmed). */
export async function setSkills(memberId: string, list: string[]) {
  const db = await getDb();
  const skills = normalizeSkills(list).slice(0, 80);
  await db.transaction(async (tx) => {
    await tx.delete(memberSkills).where(and(eq(memberSkills.memberId, memberId), eq(memberSkills.state, "confirmed")));
    if (skills.length) {
      await tx.delete(memberSkills).where(and(eq(memberSkills.memberId, memberId), inArray(memberSkills.skill, skills)));
      await tx.insert(memberSkills).values(skills.map((skill) => ({ memberId, skill, state: "confirmed", source: "manual" })));
    }
  });
}

/** Skills read from a resume wait as "suggested" until the member confirms them. */
export async function suggestSkills(memberId: string, list: string[]) {
  const db = await getDb();
  const skills = normalizeSkills(list).slice(0, 80);
  await db.delete(memberSkills).where(and(eq(memberSkills.memberId, memberId), eq(memberSkills.state, "suggested")));
  if (!skills.length) return;
  await db
    .insert(memberSkills)
    .values(skills.map((skill) => ({ memberId, skill, state: "suggested", source: "resume" })))
    .onConflictDoNothing();
}

/** Confirm some suggested skills and drop the rest. */
export async function confirmSuggested(memberId: string, keep: string[]) {
  const db = await getDb();
  const wanted = new Set(normalizeSkills(keep).map((s) => s.toLowerCase()));
  const rows = await db.select().from(memberSkills).where(and(eq(memberSkills.memberId, memberId), eq(memberSkills.state, "suggested")));
  const yes = rows.filter((r) => wanted.has(r.skill.toLowerCase())).map((r) => r.skill);
  await db.delete(memberSkills).where(and(eq(memberSkills.memberId, memberId), eq(memberSkills.state, "suggested")));
  if (yes.length) {
    await db
      .insert(memberSkills)
      .values(yes.map((skill) => ({ memberId, skill, state: "confirmed", source: "resume" })))
      .onConflictDoNothing();
  }
}

/**
 * Tailoring answers for a missing keyword: "used" or "know" adds it to the profile, "not_yet"
 * puts it on the learn-next list. Nothing is added to the profile without the member saying so.
 */
export async function answerSkill(memberId: string, skillRaw: string, answer: "used" | "know" | "not_yet") {
  const [skill] = normalizeSkills([skillRaw]);
  if (!skill) throw new HttpError(400, "Unknown skill.");
  const db = await getDb();
  const state = answer === "not_yet" ? "learning" : "confirmed";
  await db
    .insert(memberSkills)
    .values({ memberId, skill, state, source: "tailor" })
    .onConflictDoUpdate({ target: [memberSkills.memberId, memberSkills.skill], set: { state, source: "tailor" } });
  return skill;
}

export async function removeLearning(memberId: string, skill: string) {
  const db = await getDb();
  await db.delete(memberSkills).where(and(eq(memberSkills.memberId, memberId), eq(memberSkills.skill, skill), eq(memberSkills.state, "learning")));
}

/** Goal settings; the first 30-day sprint starts the first day the member opens the app. */
export async function getSettings(memberId: string, today: string) {
  const db = await getDb();
  const p = await ensureProfile(memberId);
  if (!p.sprintStart && /^\d{4}-\d{2}-\d{2}$/.test(today)) {
    await db.update(profiles).set({ sprintStart: today }).where(eq(profiles.memberId, memberId));
    return { goal: p.goal, sprintStart: today, feedSeenAt: p.feedSeenAt?.toISOString() ?? "" };
  }
  return { goal: p.goal, sprintStart: p.sprintStart || today, feedSeenAt: p.feedSeenAt?.toISOString() ?? "" };
}

/** Remember when the member last looked at the feed; returns the previous time ("" on a first visit). */
export async function touchFeedSeen(memberId: string): Promise<string> {
  const db = await getDb();
  const p = await ensureProfile(memberId);
  await db.update(profiles).set({ feedSeenAt: sql`now()` }).where(eq(profiles.memberId, memberId));
  return p.feedSeenAt?.toISOString() ?? "";
}
