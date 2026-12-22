export type CompilerKind = "tectonic" | "xelatex" | "pdflatex";
export type ProjectMode = "latex" | "structured";
export type CompileStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";
export type DiagnosticSeverity = "error" | "warning" | "info";
export type VersionReason = "manual" | "auto" | "pre_restore" | "import";

export interface CompileDiagnostic {
  severity: DiagnosticSeverity;
  file: string;
  line: number;
  message: string;
  raw?: string;
}

export interface SyncTexAnchor {
  file: string;
  line: number;
  page: number;
  /** Normalized 0..1 coordinates on the page. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SyncTexMap {
  anchors: SyncTexAnchor[];
}

export interface VersionManifestFile {
  path: string;
  kind: "file" | "folder";
  mimeType: string;
  isBinary: boolean;
  sizeBytes: number;
  textContent: string | null;
}

export interface VersionManifest {
  mainFilePath: string;
  compiler: CompilerKind;
  files: VersionManifestFile[];
}

export interface ProjectFileDTO {
  id: string;
  path: string;
  kind: "file" | "folder";
  mimeType: string;
  isBinary: boolean;
  sizeBytes: number;
  rev: number;
  textContent: string | null;
  updatedAt: string;
}

export interface CompileSummaryDTO {
  id: string;
  sourceRev: number;
  compiler: CompilerKind;
  status: CompileStatus;
  durationMs: number | null;
  errorCount: number;
  warningCount: number;
  diagnostics: CompileDiagnostic[];
  log: string;
  hasPdf: boolean;
  /** True when the server used the built-in preview fallback instead of a native TeX binary. */
  fallbackPreview?: boolean;
  synctex: SyncTexMap | null;
  createdAt: string;
}

export interface ProjectMetaDTO {
  id: string;
  title: string;
  isBase: boolean;
  postId: string;
  mode: ProjectMode;
  compiler: CompilerKind;
  mainFilePath: string;
  autoCompile: boolean;
  currentRev: number;
  lastCompileId: string | null;
  updatedAt: string;
}

export interface VersionSummaryDTO {
  id: string;
  label: string;
  reason: VersionReason;
  sourceRev: number;
  fileCount: number;
  createdAt: string;
}
