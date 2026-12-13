import { isUuid } from "@/lib/server/boards";
import { handle, notFound } from "@/lib/server/http";
import { restorePost } from "@/lib/server/posts";
import { requireAdmin } from "@/lib/server/session";

export async function POST(_req: Request, ctx: RouteContext<"/api/posts/[id]/restore">) {
  return handle(async () => {
    const me = await requireAdmin();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    return { post: await restorePost(id, me) };
  });
}
