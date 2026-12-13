import { isUuid } from "@/lib/server/boards";
import { handle, notFound } from "@/lib/server/http";
import { requesterResumeOwner } from "@/lib/server/referrals";
import { resumeFile } from "@/lib/server/resume";
import { requireMember } from "@/lib/server/session";

/** The requester's resume PDF, for the member they asked (while the request is open). */
export async function GET(_req: Request, ctx: RouteContext<"/api/referrals/[id]/resume">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    const owner = await requesterResumeOwner(me.id, id);
    const file = await resumeFile(owner);
    if (!file) throw notFound("They haven't uploaded a resume.");
    return new Response(new Uint8Array(file.data), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${file.name.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
