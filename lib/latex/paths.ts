/**
 * Safe project file path normalization and classification.
 * Prevents path traversal (`..`, absolute paths, backslashes, control chars).
 */

const TEXT_EXTENSIONS = new Set([
  ".tex",
  ".sty",
  ".cls",
  ".bib",
  ".bst",
  ".bbl",
  ".cfg",
  ".def",
  ".dtx",
  ".ins",
  ".md",
  ".txt",
  ".csv",
  ".json",
  ".yml",
  ".yaml",
  ".gitignore",
  "LICENSE",
]);

const MIME_BY_EXT: Record<string, string> = {
  ".tex": "text/x-tex",
  ".sty": "text/x-tex",
  ".cls": "text/x-tex",
  ".bib": "text/x-bibtex",
  ".md": "text/markdown",
  ".txt": "text/plain",
  ".json": "application/json",
  ".csv": "text/csv",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

export function normalizeProjectPath(raw: string): string {
  const cleaned = raw.replace(/\\/g, "/").trim().replace(/^\/+/, "").replace(/\/+/g, "/").replace(/\/$/, "");
  if (!cleaned) throw new Error("File path cannot be empty.");
  if (cleaned.length > 240) throw new Error("File path is too long.");
  if (/[\x00-\x1f\x7f]/.test(cleaned)) throw new Error("File path contains invalid characters.");

  const segments = cleaned.split("/");
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") {
      throw new Error(`Invalid path segment "${seg}".`);
    }
    if (/[<>:"|?*]/.test(seg)) {
      throw new Error(`Path segment "${seg}" contains unsupported characters.`);
    }
  }
  return segments.join("/");
}

export function extOf(path: string): string {
  const base = path.split("/").pop() ?? path;
  const idx = base.lastIndexOf(".");
  if (idx <= 0) return base;
  return base.slice(idx).toLowerCase();
}

export function isBinaryPath(path: string): boolean {
  const ext = extOf(path);
  if (TEXT_EXTENSIONS.has(ext) || TEXT_EXTENSIONS.has(path.split("/").pop() ?? "")) return false;
  return /\.(png|jpe?g|gif|webp|bmp|ico|pdf|ttf|otf|woff2?|zip|eps)$/i.test(path);
}

export function mimeTypeOf(path: string): string {
  const ext = extOf(path);
  return MIME_BY_EXT[ext] ?? (isBinaryPath(path) ? "application/octet-stream" : "text/plain");
}

export function parentDirOf(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx === -1 ? "" : path.slice(0, idx);
}

export function baseNameOf(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx === -1 ? path : path.slice(idx + 1);
}

export function isSubPath(candidate: string, folder: string): boolean {
  return candidate === folder || candidate.startsWith(`${folder}/`);
}
