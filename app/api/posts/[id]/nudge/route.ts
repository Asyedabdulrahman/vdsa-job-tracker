import { isUuid } from "@/lib/server/boards";
import { badRequest, handle, notFound, readJson } from "@/lib/server/http";
import { notify } from "@/lib/server/notify";
import { getPost } from "@/lib/server/posts";
import { requireAdmin } from "@/lib/server/session";
import { getDb } from "@/lib/server/db";
import { events } from "@/lib/server/schema";

/** Admin: tell chosen members "this job fits you". */
export async function POST(req: Request, ctx: RouteContext<"/api/posts/[id]/nudge">) {
  return handle(async () => {
    const me = await requireAdmin();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    const body = await readJson(req);
    const ids = (Array.isArray(body.memberIds) ? body.memberIds : []).filter(isUuid).slice(0, 200);
    if (!ids.length) throw badRequest("Pick at least one member.");
    const post = await getPost(id);
    await notify(ids, {
      kind: "nudge",
      title: `${post.company} could be a good fit for you`,
      body: `${post.role || "A new role"}${post.location ? ` · ${post.location}` : ""}. Take a look and apply.`,
      href: `/for-you?post=${id}`,
    });
    const db = await getDb();
    await db.insert(events).values({ memberId: me.id, type: "nudge_sent", data: { postId: id, count: ids.length } });
    return { sent: ids.length };
  });
}
