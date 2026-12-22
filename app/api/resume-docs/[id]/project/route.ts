import { isUuid } from "@/lib/server/boards";
import { handle, notFound, readJson } from "@/lib/server/http";
import { getProject, updateProjectMeta } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function GET(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]/project">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    return getProject(me.id, id);
  });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/resume-docs/[id]/project">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    const body = await readJson(req);
    return { project: await updateProjectMeta(me.id, id, body) };
  });
}
