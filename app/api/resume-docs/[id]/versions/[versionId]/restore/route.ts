import { isUuid } from "@/lib/server/boards";
import { handle, notFound } from "@/lib/server/http";
import { restoreVersion } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function POST(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]/versions/[versionId]/restore">) {
  return handle(async () => {
    const me = await requireMember();
    const { id, versionId } = await ctx.params;
    if (!isUuid(id) || !isUuid(versionId)) throw notFound();
    return restoreVersion(me.id, id, versionId);
  });
}
