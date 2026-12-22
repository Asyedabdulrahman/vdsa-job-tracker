import JSZip from "jszip";
import { isBinaryPath, mimeTypeOf, normalizeProjectPath } from "@/lib/latex/paths";
import { isUuid } from "@/lib/server/boards";
import { HttpError, handle, notFound } from "@/lib/server/http";
import { MAX_PROJECT_FILE_BYTES, createProjectFile, createVersion, getProject, updateProjectMeta } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function POST(req: Request, ctx: RouteContext<"/api/resume-docs/[id]/import">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "Please upload a .zip or .tex file.");
    if (file.size > MAX_PROJECT_FILE_BYTES * 4) throw new HttpError(400, "Archive exceeds 20 MB limit.");

    await createVersion(me.id, id, `Before importing ${file.name}`, "import");
    const bytes = Buffer.from(await file.arrayBuffer());
    const added: string[] = [];

    if (file.name.toLowerCase().endsWith(".zip")) {
      const zip = await JSZip.loadAsync(bytes);
      const entries = Object.values(zip.files);
      for (const entry of entries) {
        if (entry.dir) continue;
        // Strip single top-level directory if present in Overleaf exports
        let safePath: string;
        try {
          safePath = normalizeProjectPath(entry.name);
        } catch {
          continue;
        }
        if (safePath.startsWith("__MACOSX/")) continue;
        const data = await entry.async("nodebuffer");
        const binary = isBinaryPath(safePath);
        try {
          await createProjectFile(me.id, id, {
            path: safePath,
            kind: "file",
            mimeType: mimeTypeOf(safePath),
            textContent: binary ? undefined : data.toString("utf8"),
            binaryData: binary ? data : undefined,
          });
          added.push(safePath);
        } catch {
          // Skip duplicates gracefully during import
        }
      }
      const firstTex = added.find((p) => p.endsWith(".tex"));
      if (firstTex) {
        await updateProjectMeta(me.id, id, { mainFilePath: firstTex });
      }
    } else {
      const safePath = normalizeProjectPath(file.name);
      await createProjectFile(me.id, id, {
        path: safePath,
        kind: "file",
        mimeType: mimeTypeOf(safePath),
        textContent: bytes.toString("utf8"),
      });
      added.push(safePath);
    }

    const updated = await getProject(me.id, id);
    return { added, ...updated };
  });
}
