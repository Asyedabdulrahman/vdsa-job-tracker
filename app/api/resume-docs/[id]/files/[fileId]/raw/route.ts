import { isUuid } from "@/lib/server/boards";
import { notFound } from "@/lib/server/http";
import { getProjectFileRaw } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function GET(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]/files/[fileId]/raw">) {
  try {
    const me = await requireMember();
    const { id, fileId } = await ctx.params;
    if (!isUuid(id) || !isUuid(fileId)) throw notFound();
    const f = await getProjectFileRaw(me.id, id, fileId);
    return new Response(new Uint8Array(f.data), {
      headers: {
        "Content-Type": f.mimeType,
        "Content-Disposition": `inline; filename="${f.name.replace(/[^\w.\- ()]/g, "_")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e: unknown) {
    const status = (e as { status?: number })?.status ?? 404;
    const msg = e instanceof Error ? e.message : "Not found";
    return Response.json({ error: msg }, { status });
  }
}
