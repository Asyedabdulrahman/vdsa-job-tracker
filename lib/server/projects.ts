import "server-only";
/**
 * Server-side service for Overleaf-style multi-file LaTeX resume projects.
 * Enforces TLA+ safety invariants:
 *  - MainFileAlwaysExists: mainFilePath always references an existing regular file.
 *  - Optimistic concurrency: save checks expectedRev against file/project rev.
 *  - Atomic restore: RestoreVersion always writes a `pre_restore` snapshot first.
 *  - Strict member ownership on every query.
 */
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { isBinaryPath, isSubPath, mimeTypeOf, normalizeProjectPath } from "../latex/paths";
import { stripLatex } from "../latex/strip";
import type {
  CompileStatus,
  CompileSummaryDTO,
  CompilerKind,
  ProjectFileDTO,
  ProjectMetaDTO,
  ProjectMode,
  VersionManifest,
  VersionReason,
  VersionSummaryDTO,
} from "../latex/types";
import { sanitizeDoc, toLatex } from "../resumeDoc";
import { compileLatexProject } from "./compiler";
import { getDb } from "./db";
import { HttpError, notFound } from "./http";
import {
  resumeCompiles,
  resumeDocs,
  resumeProjectBlobs,
  resumeProjectFiles,
  resumeVersions,
} from "./schema";

export const MAX_PROJECT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PROJECT_FILES = 100;

const VALID_COMPILERS: CompilerKind[] = ["tectonic", "xelatex", "pdflatex"];
const VALID_MODES: ProjectMode[] = ["latex", "structured"];

function toMeta(r: typeof resumeDocs.$inferSelect): ProjectMetaDTO {
  return {
    id: r.id,
    title: r.title,
    isBase: r.isBase,
    postId: r.postId ?? "",
    mode: (VALID_MODES.includes(r.mode as ProjectMode) ? r.mode : "latex") as ProjectMode,
    compiler: (VALID_COMPILERS.includes(r.compiler as CompilerKind) ? r.compiler : "tectonic") as CompilerKind,
    mainFilePath: r.mainFilePath || "main.tex",
    autoCompile: r.autoCompile,
    currentRev: r.currentRev ?? 1,
    lastCompileId: r.lastCompileId ?? null,
    updatedAt: r.updatedAt.toISOString(),
  };
}

function toFileDTO(r: typeof resumeProjectFiles.$inferSelect): ProjectFileDTO {
  return {
    id: r.id,
    path: r.path,
    kind: r.kind === "folder" ? "folder" : "file",
    mimeType: r.mimeType,
    isBinary: r.isBinary,
    sizeBytes: r.sizeBytes,
    rev: r.rev,
    textContent: r.isBinary || r.kind === "folder" ? null : (r.textContent ?? ""),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function toCompileDTO(r: typeof resumeCompiles.$inferSelect): CompileSummaryDTO {
  return {
    id: r.id,
    sourceRev: r.sourceRev,
    compiler: (VALID_COMPILERS.includes(r.compiler as CompilerKind) ? r.compiler : "tectonic") as CompilerKind,
    status: r.status as CompileStatus,
    durationMs: r.durationMs ?? null,
    errorCount: r.errorCount,
    warningCount: r.warningCount,
    diagnostics: r.diagnostics ?? [],
    log: r.log ?? "",
    hasPdf: !!r.pdfSizeBytes && r.pdfSizeBytes > 0,
    fallbackPreview: !r.pdfSizeBytes && (r.log ?? "").includes("built-in LaTeX preview"),
    synctex: r.synctex ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

async function requireDocRow(memberId: string, docId: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(resumeDocs)
    .where(and(eq(resumeDocs.id, docId), eq(resumeDocs.memberId, memberId)))
    .limit(1);
  if (!row) throw notFound("That resume project doesn't exist.");
  return row;
}

/**
 * Lazily seed `main.tex` from the legacy `resume_docs.content` JSON the first time
 * a document is opened in the Overleaf IDE. Zero data loss.
 */
async function ensureSeeded(row: typeof resumeDocs.$inferSelect) {
  const db = await getDb();
  const existing = await db
    .select({ id: resumeProjectFiles.id })
    .from(resumeProjectFiles)
    .where(eq(resumeProjectFiles.docId, row.id))
    .limit(1);
  if (existing.length > 0) return;

  const latex = toLatex(sanitizeDoc(row.content));
  const path = normalizeProjectPath(row.mainFilePath || "main.tex");
  await db.insert(resumeProjectFiles).values({
    docId: row.id,
    path,
    kind: "file",
    mimeType: "text/x-tex",
    textContent: latex,
    isBinary: false,
    sizeBytes: Buffer.byteLength(latex, "utf8"),
    rev: 1,
  });
}

export async function getProject(memberId: string, docId: string) {
  const db = await getDb();
  const row = await requireDocRow(memberId, docId);
  await ensureSeeded(row);

  const files = await db
    .select()
    .from(resumeProjectFiles)
    .where(eq(resumeProjectFiles.docId, docId))
    .orderBy(asc(resumeProjectFiles.path));

  const [lastCompile] = await db
    .select({
      id: resumeCompiles.id,
      docId: resumeCompiles.docId,
      sourceRev: resumeCompiles.sourceRev,
      compiler: resumeCompiles.compiler,
      status: resumeCompiles.status,
      durationMs: resumeCompiles.durationMs,
      errorCount: resumeCompiles.errorCount,
      warningCount: resumeCompiles.warningCount,
      diagnostics: resumeCompiles.diagnostics,
      log: resumeCompiles.log,
      synctex: resumeCompiles.synctex,
      pdfData: resumeCompiles.pdfData,
      pdfSizeBytes: resumeCompiles.pdfSizeBytes,
      createdAt: resumeCompiles.createdAt,
    })
    .from(resumeCompiles)
    .where(eq(resumeCompiles.docId, docId))
    .orderBy(desc(resumeCompiles.createdAt))
    .limit(1);

  return {
    project: toMeta(row),
    legacyContent: sanitizeDoc(row.content),
    files: files.map(toFileDTO),
    lastCompile: lastCompile ? toCompileDTO(lastCompile) : null,
  };
}

export async function updateProjectMeta(
  memberId: string,
  docId: string,
  patch: { title?: unknown; mainFilePath?: unknown; compiler?: unknown; autoCompile?: unknown; isBase?: unknown; mode?: unknown },
): Promise<ProjectMetaDTO> {
  const db = await getDb();
  const row = await requireDocRow(memberId, docId);
  await ensureSeeded(row);

  const set: Partial<typeof resumeDocs.$inferInsert> = {
    updatedAt: new Date(),
  };
  let bumpRev = false;

  if (typeof patch.title === "string" && patch.title.trim()) {
    set.title = patch.title.trim().slice(0, 80);
  }
  if (typeof patch.autoCompile === "boolean") {
    set.autoCompile = patch.autoCompile;
  }
  if (typeof patch.compiler === "string" && VALID_COMPILERS.includes(patch.compiler as CompilerKind)) {
    set.compiler = patch.compiler;
    bumpRev = true;
  }
  if (typeof patch.mode === "string" && VALID_MODES.includes(patch.mode as ProjectMode)) {
    set.mode = patch.mode;
  }
  if (typeof patch.mainFilePath === "string") {
    const nextMain = normalizeProjectPath(patch.mainFilePath);
    const [exists] = await db
      .select({ id: resumeProjectFiles.id, kind: resumeProjectFiles.kind })
      .from(resumeProjectFiles)
      .where(and(eq(resumeProjectFiles.docId, docId), eq(resumeProjectFiles.path, nextMain)))
      .limit(1);
    if (!exists || exists.kind !== "file") {
      throw new HttpError(400, "Main file must point to an existing file in the project.");
    }
    set.mainFilePath = nextMain;
    bumpRev = true;
  }
  if (bumpRev) {
    set.currentRev = (row.currentRev ?? 1) + 1;
  }
  if (patch.isBase === true) {
    await db.update(resumeDocs).set({ isBase: false }).where(and(eq(resumeDocs.memberId, memberId), ne(resumeDocs.id, docId)));
    set.isBase = true;
  }

  const [updated] = await db.update(resumeDocs).set(set).where(eq(resumeDocs.id, docId)).returning();
  return toMeta(updated);
}

export async function createProjectFile(
  memberId: string,
  docId: string,
  input: { path: string; kind?: "file" | "folder"; textContent?: string; binaryData?: Buffer; mimeType?: string },
): Promise<{ file: ProjectFileDTO; currentRev: number }> {
  const db = await getDb();
  const row = await requireDocRow(memberId, docId);
  await ensureSeeded(row);

  let safePath: string;
  try {
    safePath = normalizeProjectPath(input.path);
  } catch (e) {
    throw new HttpError(400, e instanceof Error ? e.message : "Invalid file path.");
  }

  const count = (await db.select({ id: resumeProjectFiles.id }).from(resumeProjectFiles).where(eq(resumeProjectFiles.docId, docId))).length;
  if (count >= MAX_PROJECT_FILES) {
    throw new HttpError(400, `Project limit reached (${MAX_PROJECT_FILES} files/folders).`);
  }

  const kind = input.kind === "folder" ? "folder" : "file";
  const isBinary = kind === "file" && (!!input.binaryData || isBinaryPath(safePath));
  if (input.binaryData && input.binaryData.length > MAX_PROJECT_FILE_BYTES) {
    throw new HttpError(400, "File exceeds the 5 MB limit.");
  }
  const textContent = kind === "file" && !isBinary ? (input.textContent ?? "") : null;
  const sizeBytes = kind === "folder" ? 0 : isBinary ? (input.binaryData?.length ?? 0) : Buffer.byteLength(textContent ?? "", "utf8");
  const mimeType = input.mimeType || (kind === "folder" ? "inode/directory" : mimeTypeOf(safePath));
  const nextRev = (row.currentRev ?? 1) + 1;

  try {
    const file = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(resumeProjectFiles)
        .values({
          docId,
          path: safePath,
          kind,
          mimeType,
          textContent,
          isBinary,
          sizeBytes,
          rev: 1,
        })
        .returning();
      if (isBinary && input.binaryData) {
        await tx.insert(resumeProjectBlobs).values({ fileId: created.id, data: input.binaryData });
      }
      await tx.update(resumeDocs).set({ currentRev: nextRev, updatedAt: new Date() }).where(eq(resumeDocs.id, docId));
      return created;
    });
    return { file: toFileDTO(file), currentRev: nextRev };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("unique") || msg.includes("duplicate")) {
      throw new HttpError(409, `"${safePath}" already exists in this project.`);
    }
    throw err;
  }
}

export async function updateProjectFile(
  memberId: string,
  docId: string,
  fileId: string,
  patch: { textContent?: unknown; path?: unknown; expectedRev?: unknown },
): Promise<{ file: ProjectFileDTO; currentRev: number; mainFilePath: string }> {
  const db = await getDb();
  const row = await requireDocRow(memberId, docId);
  const [existing] = await db
    .select()
    .from(resumeProjectFiles)
    .where(and(eq(resumeProjectFiles.id, fileId), eq(resumeProjectFiles.docId, docId)))
    .limit(1);
  if (!existing) throw notFound("File not found.");

  // Optimistic concurrency guard (prevents lost writes)
  if (typeof patch.expectedRev === "number" && patch.expectedRev !== existing.rev) {
    throw new HttpError(409, "This file was updated elsewhere. Refresh to load the latest version.");
  }

  let nextPath = existing.path;
  let nextMain = row.mainFilePath;
  if (typeof patch.path === "string" && patch.path !== existing.path) {
    try {
      nextPath = normalizeProjectPath(patch.path);
    } catch (e) {
      throw new HttpError(400, e instanceof Error ? e.message : "Invalid file path.");
    }
    if (row.mainFilePath === existing.path) nextMain = nextPath;
  }

  const nextText = typeof patch.textContent === "string" && !existing.isBinary && existing.kind === "file" ? patch.textContent : existing.textContent;
  const sizeBytes = existing.isBinary || existing.kind === "folder" ? existing.sizeBytes : Buffer.byteLength(nextText ?? "", "utf8");
  const nextRev = (row.currentRev ?? 1) + 1;

  const updated = await db.transaction(async (tx) => {
    const [f] = await tx
      .update(resumeProjectFiles)
      .set({
        path: nextPath,
        textContent: nextText,
        sizeBytes,
        rev: existing.rev + 1,
        updatedAt: new Date(),
      })
      .where(eq(resumeProjectFiles.id, fileId))
      .returning();
    await tx
      .update(resumeDocs)
      .set({ currentRev: nextRev, mainFilePath: nextMain, updatedAt: new Date() })
      .where(eq(resumeDocs.id, docId));
    return f;
  });

  return { file: toFileDTO(updated), currentRev: nextRev, mainFilePath: nextMain };
}

export async function deleteProjectFile(memberId: string, docId: string, fileId: string): Promise<{ currentRev: number }> {
  const db = await getDb();
  const row = await requireDocRow(memberId, docId);
  const [target] = await db
    .select()
    .from(resumeProjectFiles)
    .where(and(eq(resumeProjectFiles.id, fileId), eq(resumeProjectFiles.docId, docId)))
    .limit(1);
  if (!target) throw notFound("File not found.");

  // Enforce TLA+ invariant: MainFileAlwaysExists
  if (isSubPath(row.mainFilePath, target.path)) {
    throw new HttpError(400, "Cannot delete the main file. Set another .tex file as main first.");
  }

  const all = await db.select({ id: resumeProjectFiles.id, path: resumeProjectFiles.path }).from(resumeProjectFiles).where(eq(resumeProjectFiles.docId, docId));
  const toDelete = all.filter((f) => isSubPath(f.path, target.path));
  const nextRev = (row.currentRev ?? 1) + 1;

  await db.transaction(async (tx) => {
    for (const f of toDelete) {
      await tx.delete(resumeProjectFiles).where(eq(resumeProjectFiles.id, f.id));
    }
    await tx.update(resumeDocs).set({ currentRev: nextRev, updatedAt: new Date() }).where(eq(resumeDocs.id, docId));
  });

  return { currentRev: nextRev };
}

export async function getProjectFileRaw(memberId: string, docId: string, fileId: string): Promise<{ name: string; mimeType: string; data: Buffer }> {
  const db = await getDb();
  await requireDocRow(memberId, docId);
  const [f] = await db
    .select()
    .from(resumeProjectFiles)
    .where(and(eq(resumeProjectFiles.id, fileId), eq(resumeProjectFiles.docId, docId)))
    .limit(1);
  if (!f || f.kind === "folder") throw notFound("File not found.");
  const name = f.path.split("/").pop() ?? f.path;
  if (!f.isBinary) {
    return { name, mimeType: f.mimeType, data: Buffer.from(f.textContent ?? "", "utf8") };
  }
  const [blob] = await db.select().from(resumeProjectBlobs).where(eq(resumeProjectBlobs.fileId, f.id)).limit(1);
  if (!blob) throw notFound("File contents missing.");
  return { name, mimeType: f.mimeType, data: blob.data };
}

export async function runProjectCompile(memberId: string, docId: string): Promise<CompileSummaryDTO> {
  const db = await getDb();
  const row = await requireDocRow(memberId, docId);
  await ensureSeeded(row);

  const fileRows = await db.select().from(resumeProjectFiles).where(eq(resumeProjectFiles.docId, docId));
  const blobRows = await db
    .select({ fileId: resumeProjectBlobs.fileId, data: resumeProjectBlobs.data })
    .from(resumeProjectBlobs)
    .innerJoin(resumeProjectFiles, eq(resumeProjectFiles.id, resumeProjectBlobs.fileId))
    .where(eq(resumeProjectFiles.docId, docId));
  const blobMap = new Map(blobRows.map((b) => [b.fileId, b.data]));

  const compilerFiles = fileRows
    .filter((f) => f.kind === "file")
    .map((f) => ({
      path: f.path,
      isBinary: f.isBinary,
      textContent: f.textContent,
      data: f.isBinary ? blobMap.get(f.id) : undefined,
    }));

  const compiler = (VALID_COMPILERS.includes(row.compiler as CompilerKind) ? row.compiler : "tectonic") as CompilerKind;
  const result = await compileLatexProject({
    compiler,
    mainFilePath: row.mainFilePath || "main.tex",
    files: compilerFiles,
  });

  const [saved] = await db
    .insert(resumeCompiles)
    .values({
      docId,
      sourceRev: row.currentRev ?? 1,
      compiler: result.compiler,
      status: result.status,
      durationMs: result.durationMs,
      errorCount: result.errorCount,
      warningCount: result.warningCount,
      diagnostics: result.diagnostics,
      log: result.log,
      synctex: result.synctex,
      pdfData: result.pdfData,
      pdfSizeBytes: result.pdfData?.length ?? null,
    })
    .returning();

  await db.update(resumeDocs).set({ lastCompileId: saved.id, updatedAt: new Date() }).where(eq(resumeDocs.id, docId));
  return toCompileDTO(saved);
}

export async function getCompilePdf(memberId: string, docId: string, compileId: string): Promise<Buffer> {
  const db = await getDb();
  await requireDocRow(memberId, docId);
  const [c] = await db
    .select({ pdfData: resumeCompiles.pdfData })
    .from(resumeCompiles)
    .where(and(eq(resumeCompiles.id, compileId), eq(resumeCompiles.docId, docId)))
    .limit(1);
  if (!c?.pdfData) throw notFound("Compiled PDF not available.");
  return c.pdfData;
}

export async function buildManifest(docId: string): Promise<VersionManifest> {
  const db = await getDb();
  const [doc] = await db.select().from(resumeDocs).where(eq(resumeDocs.id, docId)).limit(1);
  const files = await db.select().from(resumeProjectFiles).where(eq(resumeProjectFiles.docId, docId)).orderBy(asc(resumeProjectFiles.path));
  return {
    mainFilePath: doc?.mainFilePath || "main.tex",
    compiler: (VALID_COMPILERS.includes(doc?.compiler as CompilerKind) ? doc?.compiler : "tectonic") as CompilerKind,
    files: files.map((f) => ({
      path: f.path,
      kind: f.kind === "folder" ? "folder" : "file",
      mimeType: f.mimeType,
      isBinary: f.isBinary,
      sizeBytes: f.sizeBytes,
      textContent: f.isBinary ? null : (f.textContent ?? ""),
    })),
  };
}

export async function listVersions(memberId: string, docId: string): Promise<VersionSummaryDTO[]> {
  const db = await getDb();
  await requireDocRow(memberId, docId);
  const rows = await db
    .select()
    .from(resumeVersions)
    .where(eq(resumeVersions.docId, docId))
    .orderBy(desc(resumeVersions.createdAt))
    .limit(50);
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    reason: r.reason as VersionReason,
    sourceRev: r.sourceRev,
    fileCount: r.manifest?.files?.length ?? 0,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createVersion(memberId: string, docId: string, label: string, reason: VersionReason = "manual"): Promise<VersionSummaryDTO> {
  const db = await getDb();
  const row = await requireDocRow(memberId, docId);
  await ensureSeeded(row);
  const manifest = await buildManifest(docId);
  const [saved] = await db
    .insert(resumeVersions)
    .values({
      docId,
      label: label.trim().slice(0, 80) || (reason === "manual" ? "Saved snapshot" : reason),
      reason,
      sourceRev: row.currentRev ?? 1,
      manifest,
    })
    .returning();
  return {
    id: saved.id,
    label: saved.label,
    reason: saved.reason as VersionReason,
    sourceRev: saved.sourceRev,
    fileCount: saved.manifest.files.length,
    createdAt: saved.createdAt.toISOString(),
  };
}

export async function restoreVersion(memberId: string, docId: string, versionId: string) {
  const db = await getDb();
  const row = await requireDocRow(memberId, docId);
  const [target] = await db
    .select()
    .from(resumeVersions)
    .where(and(eq(resumeVersions.id, versionId), eq(resumeVersions.docId, docId)))
    .limit(1);
  if (!target) throw notFound("Version snapshot not found.");

  // Enforce TLA+ RestoreVersion: always record pre_restore snapshot before overwriting.
  const preManifest = await buildManifest(docId);
  const nextRev = (row.currentRev ?? 1) + 1;

  await db.transaction(async (tx) => {
    await tx.insert(resumeVersions).values({
      docId,
      label: `Before restoring "${target.label}"`,
      reason: "pre_restore",
      sourceRev: row.currentRev ?? 1,
      manifest: preManifest,
    });

    // Replace text files atomically while preserving binary assets
    const existing = await tx.select().from(resumeProjectFiles).where(eq(resumeProjectFiles.docId, docId));
    for (const f of existing) {
      if (!f.isBinary) {
        await tx.delete(resumeProjectFiles).where(eq(resumeProjectFiles.id, f.id));
      }
    }
    for (const f of target.manifest.files) {
      if (f.isBinary) continue;
      await tx.insert(resumeProjectFiles).values({
        docId,
        path: f.path,
        kind: f.kind,
        mimeType: f.mimeType,
        textContent: f.textContent ?? "",
        isBinary: false,
        sizeBytes: f.sizeBytes,
        rev: 1,
      });
    }
    await tx
      .update(resumeDocs)
      .set({
        mainFilePath: target.manifest.mainFilePath,
        compiler: target.manifest.compiler,
        currentRev: nextRev,
        updatedAt: new Date(),
      })
      .where(eq(resumeDocs.id, docId));
  });

  return getProject(memberId, docId);
}

/** Plain text extracted across all `.tex` files for VDSA's job match scorer. */
export async function projectPlainText(memberId: string, docId: string): Promise<string> {
  const db = await getDb();
  await requireDocRow(memberId, docId);
  const files = await db.select().from(resumeProjectFiles).where(eq(resumeProjectFiles.docId, docId));
  return files
    .filter((f) => f.kind === "file" && !f.isBinary && f.path.endsWith(".tex") && f.textContent)
    .map((f) => stripLatex(f.textContent!))
    .join("\n\n");
}
