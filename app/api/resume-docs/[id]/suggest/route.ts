import { isUuid } from "@/lib/server/boards";
import { aiEnabled, aiSuggestBullets } from "@/lib/server/ai";
import { badRequest, handle, notFound, readJson } from "@/lib/server/http";
import { getPost } from "@/lib/server/posts";
import { getProfile } from "@/lib/server/profile";
import { getDoc } from "@/lib/server/resume";
import { requireMember } from "@/lib/server/session";
import { getDb } from "@/lib/server/db";
import { events } from "@/lib/server/schema";
import { and, eq, gte, sql } from "drizzle-orm";

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT ?? 20);

/** AI rewrites of resume bullets for a job. Only skills on the member's profile may be added. */
export async function POST(req: Request, ctx: RouteContext<"/api/resume-docs/[id]/suggest">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    const body = await readJson(req);
    if (!isUuid(body.postId)) throw badRequest("Pick a job to tailor for.");
    if (!aiEnabled()) return { suggestions: [], ai: false };

    const db = await getDb();
    const since = new Date(Date.now() - 24 * 3600_000);
    const [{ used }] = await db
      .select({ used: sql<number>`count(*)::int` })
      .from(events)
      .where(and(eq(events.memberId, me.id), eq(events.type, "ai_suggest"), gte(events.createdAt, since)));
    if (used >= DAILY_LIMIT) return { suggestions: [], ai: true, limited: true };

    const [doc, post, profile] = await Promise.all([getDoc(me.id, id), getPost(body.postId), getProfile(me.id)]);
    const bullets = doc.content.sections
      .filter((s) => s.kind === "experience" || s.kind === "projects")
      .flatMap((s) => s.items.flatMap((it) => it.bullets.map((b) => ({ id: b.id, text: b.text, context: [it.heading, it.subheading].filter(Boolean).join(", ") }))));
    await db.insert(events).values({ memberId: me.id, type: "ai_suggest", data: { postId: body.postId } });
    const suggestions = await aiSuggestBullets({ bullets, role: post.role, company: post.company, jd: post.jd, allowedSkills: profile.skills });
    return { suggestions, ai: true };
  });
}
