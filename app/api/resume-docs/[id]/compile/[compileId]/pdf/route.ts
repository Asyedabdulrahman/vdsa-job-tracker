import { isUuid } from "@/lib/server/boards";
import { notFound } from "@/lib/server/http";
import { getCompilePdf } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function GET(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]/compile/[compileId]/pdf">) {
  try {
    const me = await requireMember();
    const { id, compileId } = await ctx.params;
    if (!isUuid(id) || !isUuid(compileId)) throw notFound();
    const pdf = await getCompilePdf(me.id, id, compileId);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="resume.pdf"`,
        "Cache-Control": "private, immutable, max-age=3600",
      },
    });
  } catch (e: unknown) {
    const status = (e as { status?: number })?.status ?? 404;
    const msg = e instanceof Error ? e.message : "PDF not found";
    return Response.json({ error: msg }, { status });
  }
}
