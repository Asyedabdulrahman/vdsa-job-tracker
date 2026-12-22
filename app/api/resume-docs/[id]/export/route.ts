import JSZip from "jszip";
import { isUuid } from "@/lib/server/boards";
import { notFound } from "@/lib/server/http";
import { getProject, getProjectFileRaw } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function GET(_req: Request, ctx: RouteContext<"/api/resume-docs/[id]/export">) {
  try {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    const { project, files } = await getProject(me.id, id);

    const zip = new JSZip();
    for (const f of files) {
      if (f.kind === "folder") {
        zip.folder(f.path);
      } else if (f.isBinary) {
        const raw = await getProjectFileRaw(me.id, id, f.id);
        zip.file(f.path, raw.data);
      } else {
        zip.file(f.path, f.textContent ?? "");
      }
    }

    const buf = await zip.generateAsync({ type: "nodebuffer" });
    const safeName = (project.title || "resume").replace(/[^\w\-]+/g, "_");
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${safeName}.zip"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e: unknown) {
    const status = (e as { status?: number })?.status ?? 404;
    const msg = e instanceof Error ? e.message : "Export failed";
    return Response.json({ error: msg }, { status });
  }
}
