import { isBinaryPath, mimeTypeOf } from "@/lib/latex/paths";
import { isUuid } from "@/lib/server/boards";
import { HttpError, handle, notFound, readJson } from "@/lib/server/http";
import { MAX_PROJECT_FILE_BYTES, createProjectFile } from "@/lib/server/projects";
import { requireMember } from "@/lib/server/session";

export async function POST(req: Request, ctx: RouteContext<"/api/resume-docs/[id]/files">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();

    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      const folder = String(form.get("folder") ?? "").trim().replace(/^\/+|\/+$/g, "");
      if (!(file instanceof File)) throw new HttpError(400, "No file uploaded.");
      if (file.size > MAX_PROJECT_FILE_BYTES) throw new HttpError(400, "File exceeds the 5 MB limit.");
      const path = folder ? `${folder}/${file.name}` : file.name;
      const bytes = Buffer.from(await file.arrayBuffer());
      const binary = isBinaryPath(path);
      return createProjectFile(me.id, id, {
        path,
        kind: "file",
        mimeType: file.type || mimeTypeOf(path),
        textContent: binary ? undefined : bytes.toString("utf8"),
        binaryData: binary ? bytes : undefined,
      });
    }

    const body = await readJson(req);
    if (typeof body.path !== "string") throw new HttpError(400, "File path is required.");
    return createProjectFile(me.id, id, {
      path: body.path,
      kind: body.kind === "folder" ? "folder" : "file",
      textContent: typeof body.textContent === "string" ? body.textContent : "",
    });
  });
}
