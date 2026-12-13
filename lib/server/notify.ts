import "server-only";
/** In-app notifications (the bell). Email can be added later in `notify` without changing callers. */
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "./db";
import { notifications } from "./schema";

export type NotificationKind = "nudge" | "referral_request" | "referral_update" | "match" | "system";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
  read: boolean;
  created_at: string;
}

export async function notify(memberIds: string[], n: { kind: NotificationKind; title: string; body?: string; href?: string }) {
  const ids = [...new Set(memberIds)].slice(0, 2000);
  if (!ids.length) return;
  const db = await getDb();
  await db.insert(notifications).values(ids.map((memberId) => ({ memberId, kind: n.kind, title: n.title.slice(0, 200), body: (n.body ?? "").slice(0, 600), href: (n.href ?? "").slice(0, 300) })));
}

export async function listNotifications(memberId: string): Promise<{ items: AppNotification[]; unread: number }> {
  const db = await getDb();
  const rows = await db.select().from(notifications).where(eq(notifications.memberId, memberId)).orderBy(desc(notifications.createdAt)).limit(30);
  const [{ unread }] = await db
    .select({ unread: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.memberId, memberId), isNull(notifications.readAt)));
  return {
    unread,
    items: rows.map((r) => ({ id: r.id, kind: r.kind as NotificationKind, title: r.title, body: r.body, href: r.href, read: !!r.readAt, created_at: r.createdAt.toISOString() })),
  };
}

export async function markAllRead(memberId: string) {
  const db = await getDb();
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.memberId, memberId), isNull(notifications.readAt)));
}
