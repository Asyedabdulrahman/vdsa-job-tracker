import { isUuid } from "@/lib/server/boards";
import { handle, notFound, readJson } from "@/lib/server/http";
import { deleteDoc, getDoc, saveDoc } from "@/lib/server/resume";
import { requireMember } from "@/lib/server/session";

export async function GET(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    return { doc: await getDoc(me.id, id) };
  });
}

export async function PUT(req: Request, ctx: RouteContext<"/api/resume-docs/[id]">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    const body = await readJson(req);
    return { doc: await saveDoc(me.id, id, body) };
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    await deleteDoc(me.id, id);
    return { ok: true };
  });
}
