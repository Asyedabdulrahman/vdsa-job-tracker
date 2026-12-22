import { isUuid } from "@/lib/server/boards";
import { handle, notFound } from "@/lib/server/http";
import { runProjectCompile } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function POST(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]/compile">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    return { compile: await runProjectCompile(me.id, id) };
  });
}
