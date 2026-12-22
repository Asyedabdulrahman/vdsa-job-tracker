import { isUuid } from "@/lib/server/boards";
import { handle, notFound, readJson } from "@/lib/server/http";
import { deleteProjectFile, updateProjectFile } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function PUT(req: Request, ctx: RouteContext<"/api/resume-docs/[id]/files/[fileId]">) {
  return handle(async () => {
    const me = await requireMember();
    const { id, fileId } = await ctx.params;
    if (!isUuid(id) || !isUuid(fileId)) throw notFound();
    const body = await readJson(req);
    return updateProjectFile(me.id, id, fileId, body);
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]/files/[fileId]">) {
  return handle(async () => {
    const me = await requireMember();
    const { id, fileId } = await ctx.params;
    if (!isUuid(id) || !isUuid(fileId)) throw notFound();
    return deleteProjectFile(me.id, id, fileId);
  });
}
