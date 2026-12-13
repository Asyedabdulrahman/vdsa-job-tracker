import { isUuid } from "@/lib/server/boards";
import { handle, notFound } from "@/lib/server/http";
import { topMembersForPost } from "@/lib/server/matching";
import { requireAdmin } from "@/lib/server/session";

/** Admin: the members who fit this post best. */
export async function GET(_req: Request, ctx: RouteContext<"/api/posts/[id]/matches">) {
  return handle(async () => {
    await requireAdmin();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    return { matches: await topMembersForPost(id, 30) };
  });
}
