import { isUuid } from "@/lib/server/boards";
import { handle, notFound, readJson } from "@/lib/server/http";
import { deletePost, updatePost } from "@/lib/server/posts";
import { requireAdmin } from "@/lib/server/session";
import type { PostPatch } from "@/lib/feed";

export async function PATCH(req: Request, ctx: RouteContext<"/api/posts/[id]">) {
  return handle(async () => {
    await requireAdmin();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    const body = await readJson<{ patch?: PostPatch }>(req);
    return { post: await updatePost(id, body.patch ?? {}) };
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/posts/[id]">) {
  return handle(async () => {
    const me = await requireAdmin();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    return await deletePost(id, me);
  });
}
