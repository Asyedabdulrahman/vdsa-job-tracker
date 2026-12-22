import { isUuid } from "@/lib/server/boards";
import { handle, notFound, readJson } from "@/lib/server/http";
import { createVersion, listVersions } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function GET(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]/versions">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    return { versions: await listVersions(me.id, id) };
  });
}

export async function POST(req: Request, ctx: RouteContext<"/api/resume-docs/[id]/versions">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    const body = await readJson(req);
    const label = typeof body.label === "string" ? body.label : "Saved snapshot";
    return { version: await createVersion(me.id, id, label, "manual") };
  });
}
