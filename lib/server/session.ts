import "server-only";
/**
 * Who is signed in.
 *
 * For now members sign in with a preview form (email + name). When Firebase is connected, the
 * Firebase ID token is verified in /api/auth/session and the same cookie is set: nothing else
 * changes. The cookie holds the member id with an HMAC signature, so it can't be forged.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb, usingLocalDatabase } from "./db";
import { HttpError } from "./http";
import { allowedMembers, members, profiles, type MemberRow } from "./schema";

export const SESSION_COOKIE = "vdsa_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production" && process.env.DATABASE_URL) {
    throw new Error("Set SESSION_SECRET (at least 16 characters) before running in production.");
  }
  return "vdsa-local-preview-secret-change-me";
}

function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function sealSession(memberId: string): string {
  return `${memberId}.${sign(memberId)}`;
}

export function unsealSession(token: string | undefined): string | null {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  if (i <= 0) return null;
  const id = token.slice(0, i);
  const sig = Buffer.from(token.slice(i + 1));
  const expected = Buffer.from(sign(id));
  if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) return null;
  return id;
}

export async function setSessionCookie(memberId: string) {
  (await cookies()).set(SESSION_COOKIE, sealSession(memberId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export interface Me {
  id: string;
  email: string;
  name: string;
  role: "member" | "admin";
  onboarded: boolean;
}

const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

export function isAdminEmail(email: string): boolean {
  return adminEmails().includes(email.toLowerCase());
}

function toMe(m: MemberRow): Me {
  return { id: m.id, email: m.email, name: m.name, role: m.role === "admin" || isAdminEmail(m.email) ? "admin" : "member", onboarded: !!m.onboardedAt };
}

/** The signed-in member, or null. */
export async function currentMember(): Promise<Me | null> {
  const id = unsealSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [m] = await db.select().from(members).where(eq(members.id, id)).limit(1);
  if (!m) return null;
  if (!m.lastSeenAt || Date.now() - m.lastSeenAt.getTime() > 10 * 60_000) {
    await db.update(members).set({ lastSeenAt: new Date() }).where(eq(members.id, m.id));
  }
  return toMe(m);
}

export async function requireMember(): Promise<Me> {
  const me = await currentMember();
  if (!me) throw new HttpError(401, "Please sign in.");
  return me;
}

export async function requireAdmin(): Promise<Me> {
  const me = await requireMember();
  if (me.role !== "admin") throw new HttpError(403, "Only admins can do this.");
  return me;
}

/**
 * Preview sign-in asks only for an email, so anyone could type someone else's. It is on for local
 * development and off in production unless ALLOW_PREVIEW_SIGNIN=true (for a private demo).
 * Firebase sign-in replaces it.
 */
export function previewSignInEnabled(): boolean {
  if (process.env.ALLOW_PREVIEW_SIGNIN === "true") return true;
  if (process.env.ALLOW_PREVIEW_SIGNIN === "false") return false;
  return process.env.NODE_ENV !== "production";
}

/** Find or create the member for an email (used by preview sign-in now, Firebase later). */
export async function signInWithEmail(emailRaw: string, nameRaw: string): Promise<Me> {
  const email = emailRaw.trim().toLowerCase();
  const name = nameRaw.trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  const db = await getDb();

  if (process.env.REQUIRE_MEMBER_LIST === "true" && !isAdminEmail(email)) {
    const [allowed] = await db.select().from(allowedMembers).where(sql`lower(${allowedMembers.email}) = ${email}`).limit(1);
    if (!allowed) throw new HttpError(403, "This email isn't on the VDSA member list. Ask an admin to add you.");
  }

  const [existing] = await db.select().from(members).where(sql`lower(${members.email}) = ${email}`).limit(1);
  const role = isAdminEmail(email) ? "admin" : (existing?.role ?? "member");
  let row: MemberRow;
  if (existing) {
    [row] = await db
      .update(members)
      .set({ role, name: existing.name || name, lastSeenAt: new Date() })
      .where(eq(members.id, existing.id))
      .returning();
  } else {
    // On the local database the first person to sign in becomes an admin, so a fresh setup is usable.
    // On Neon, admins come only from ADMIN_EMAILS.
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(members);
    const firstLocal = usingLocalDatabase() && count === 0;
    [row] = await db
      .insert(members)
      .values({ email, name, role: firstLocal ? "admin" : role, lastSeenAt: new Date() })
      .returning();
    await db.insert(profiles).values({ memberId: row.id }).onConflictDoNothing();
  }
  await setSessionCookie(row.id);
  return toMe(row);
}
