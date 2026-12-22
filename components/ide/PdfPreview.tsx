"use client";

import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Moon,
  RefreshCw,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CompileSummaryDTO, CompilerKind } from "@/lib/latex/types";
import { cx } from "../ui";

/**
 * Overleaf-style right pane:
 *  - Toolbar: Recompile button + Auto-compile/compiler menu, Diagnostics badge, Download,
 *    Uploaded PDF / Compiled LaTeX toggle, Upload/Replace PDF button next to Moon (invert) toggle,
 *    Page nav, Zoom controls.
 *  - Renders exact PDF bytes (either uploaded PDF or compiled LaTeX PDF) via `pdfjs-dist`
 *    with automatic fallback to the browser's built-in PDF viewer so fonts & layout stay 100% faithful.
 */
export function PdfPreview({
  docId,
  mainSource,
  compile,
  compiling,
  compiler,
  autoCompile,
  uploadedPdfUrl,
  uploadingPdf,
  showUploaded,
  onToggleShowUploaded,
  onUploadPdf,
  onRecompile,
  onToggleAutoCompile,
  onChangeCompiler,
  onToggleDiagnostics,
  onPrintFallback,
}: {
  docId: string;
  mainSource: string;
  compile: CompileSummaryDTO | null;
  compiling: boolean;
  compiler: CompilerKind;
  autoCompile: boolean;
  uploadedPdfUrl: string | null;
  uploadingPdf: boolean;
  showUploaded: boolean;
  onToggleShowUploaded: (next: boolean) => void;
  onUploadPdf: (file: File) => void;
  onRecompile: () => void;
  onToggleAutoCompile: (next: boolean) => void;
  onChangeCompiler: (c: CompilerKind) => void;
  onToggleDiagnostics: () => void;
  onPrintFallback: () => void;
}) {
  const [zoom, setZoom] = useState(100);
  const [page, setPage] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [invert, setInvert] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [failedPdfUrl, setFailedPdfUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const compiledPdfUrl =
    compile && compile.hasPdf
      ? `/api/resume-docs/${docId}/compile/${compile.id}/pdf`
      : null;
  const pdfUrl = showUploaded && uploadedPdfUrl ? uploadedPdfUrl : compiledPdfUrl;
  const pdfRenderFailed = !!pdfUrl && failedPdfUrl === pdfUrl;

  // Render real PDF page with pdfjs-dist when available; fall back to native iframe viewer if worker fails.
  useEffect(() => {
    if (!pdfUrl || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
      }
      const loadingTask = pdfjs.getDocument({ url: pdfUrl });
      const pdf = await loadingTask.promise;
      if (cancelled) return;
      setNumPages(pdf.numPages);
      const safePage = Math.max(1, Math.min(page, pdf.numPages));
      if (safePage !== page) setPage(safePage);
      const pdfPage = await pdf.getPage(safePage);
      if (cancelled || !canvasRef.current) return;
      const scale = (zoom / 100) * 1.4;
      const viewport = pdfPage.getViewport({ scale });
      const canvas = canvasRef.current;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      await pdfPage.render({ canvasContext: ctx, viewport, canvas }).promise;
    })().catch(() => {
      if (!cancelled) setFailedPdfUrl(pdfUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [pdfUrl, page, zoom]);

  const issueCount = (compile?.errorCount ?? 0) + (compile?.warningCount ?? 0);

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface-2/60">
      {/* Overleaf-style preview toolbar */}
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-line bg-panel px-2">
        <div className="relative flex items-center">
          <button
            type="button"
            disabled={compiling}
            onClick={() => {
              onToggleShowUploaded(false);
              onRecompile();
            }}
            className="inline-flex h-7 items-center gap-1.5 rounded-l-md bg-emerald-700 px-2.5 text-[12px] font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {compiling ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            <span>{compiling ? "Compiling" : "Recompile"}</span>
          </button>
          <button
            type="button"
            aria-label="Compiler options"
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex h-7 items-center rounded-r-md border-l border-emerald-600 bg-emerald-700 px-1.5 text-white hover:bg-emerald-800"
          >
            <ChevronDown className="size-3.5" />
          </button>

          {menuOpen && (
            <div
              onMouseLeave={() => setMenuOpen(false)}
              className="absolute left-0 top-8 z-30 w-48 rounded-lg border border-line bg-surface p-2 text-[12px] shadow-lg"
            >
              <label className="flex cursor-pointer items-center justify-between rounded px-2 py-1.5 hover:bg-surface-2">
                <span>Auto compile</span>
                <input
                  type="checkbox"
                  checked={autoCompile}
                  onChange={(e) => onToggleAutoCompile(e.target.checked)}
                />
              </label>
              <div className="my-1 border-t border-line" />
              <p className="px-2 py-1 font-mono text-[10px] uppercase text-subtle">Compiler</p>
              {(["tectonic", "xelatex", "pdflatex"] as CompilerKind[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    onChangeCompiler(c);
                    setMenuOpen(false);
                  }}
                  className={cx(
                    "flex w-full items-center justify-between rounded px-2 py-1 text-left hover:bg-surface-2",
                    compiler === c && "font-semibold text-accent",
                  )}
                >
                  <span>{c}</span>
                  {compiler === c && <span className="size-1.5 rounded-full bg-accent" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Diagnostics badge */}
        <button
          type="button"
          onClick={onToggleDiagnostics}
          title="Open logs & diagnostics"
          className={cx(
            "inline-flex h-7 items-center gap-1 rounded-md border px-2 font-mono text-[11px] font-medium",
            (compile?.errorCount ?? 0) > 0
              ? "border-rose-300 bg-rose-50 text-rose-700"
              : issueCount > 0
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-line bg-surface text-muted hover:text-fg",
          )}
        >
          <AlertTriangle className="size-3" />
          <span>{issueCount}</span>
        </button>

        {/* Download PDF */}
        {pdfUrl ? (
          <a
            href={pdfUrl}
            download="resume.pdf"
            title="Download PDF"
            className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
          >
            <Download className="size-3.5" />
          </a>
        ) : (
          <button
            type="button"
            onClick={onPrintFallback}
            title="Print / Save as PDF"
            className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
          >
            <Download className="size-3.5" />
          </button>
        )}

        {/* Right-side controls: Uploaded PDF toggle, Upload/Replace PDF, Moon invert, Page nav, Zoom */}
        <div className="ml-auto flex items-center gap-1">
          {uploadedPdfUrl && (
            <button
              type="button"
              onClick={() => onToggleShowUploaded(!showUploaded)}
              title={showUploaded ? "Switch to compiled LaTeX preview" : "View exact uploaded PDF"}
              className={cx(
                "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors",
                showUploaded
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-line bg-surface text-muted hover:text-fg",
              )}
            >
              <FileText className="size-3" />
              <span className="hidden sm:inline">{showUploaded ? "PDF" : "LaTeX"}</span>
            </button>
          )}

          {/* Upload / Replace exact PDF resume button (right next to Moon icon) */}
          <input
            ref={uploadRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadPdf(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={uploadingPdf}
            onClick={() => uploadRef.current?.click()}
            title={uploadedPdfUrl ? "Replace uploaded resume PDF" : "Upload resume PDF (renders exact font & layout)"}
            aria-label={uploadedPdfUrl ? "Replace uploaded resume PDF" : "Upload resume PDF"}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface px-2 text-[11px] font-medium text-fg hover:bg-surface-2 disabled:opacity-50"
          >
            {uploadingPdf ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />}
            <span className="hidden md:inline">{uploadedPdfUrl ? "Replace" : "Upload PDF"}</span>
          </button>

          <button
            type="button"
            onClick={() => setInvert((v) => !v)}
            title="Invert preview colors"
            className={cx(
              "flex size-7 items-center justify-center rounded-md",
              invert ? "bg-select text-select-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
            )}
          >
            <Moon className="size-3.5" />
          </button>
        </div>

        {pdfUrl && !pdfRenderFailed && (
          <div className="flex items-center gap-0.5 text-[11.5px] text-muted">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex size-6 items-center justify-center rounded hover:bg-surface-2 disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <span className="font-mono tabular-nums">
              {page} / {numPages}
            </span>
            <button
              type="button"
              disabled={page >= numPages}
              onClick={() => setPage((p) => Math.min(numPages, p + 1))}
              className="flex size-6 items-center justify-center rounded hover:bg-surface-2 disabled:opacity-40"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-0.5 text-[11.5px] text-muted">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(50, z - 10))}
            className="flex size-6 items-center justify-center rounded hover:bg-surface-2"
          >
            <ZoomOut className="size-3.5" />
          </button>
          <span className="w-10 text-center font-mono tabular-nums">{zoom}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(200, z + 10))}
            className="flex size-6 items-center justify-center rounded hover:bg-surface-2"
          >
            <ZoomIn className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Preview Canvas / Paper */}
      <div className="scroll-thin min-h-0 flex-1 overflow-auto p-4 md:p-6">
        {pdfUrl ? (
          pdfRenderFailed ? (
            <iframe
              key={pdfUrl}
              src={`${pdfUrl}#zoom=${zoom}`}
              title="Resume PDF preview"
              className={cx("h-full min-h-[75vh] w-full rounded border border-line bg-white shadow-md", invert && "invert")}
            />
          ) : (
            <div className="flex justify-center">
              <canvas
                ref={canvasRef}
                className={cx("rounded bg-white shadow-md", invert && "invert")}
              />
            </div>
          )
        ) : (
          <div className="mx-auto flex flex-col items-center gap-3">
            {compile?.fallbackPreview && (
              <div className="w-full max-w-[794px] rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-1.5 text-[11.5px] text-amber-900 print:hidden">
                Live LaTeX preview mode (click <strong>Upload PDF</strong> above to view your exact PDF, or install <strong>Tectonic</strong> for native TeX PDF compilation).
              </div>
            )}
            <div
              id="resume-print"
              className={cx(
                "w-full max-w-[794px] origin-top rounded bg-white px-[48px] py-[42px] text-[#111] shadow-[0_1px_4px_rgba(0,0,0,.08),0_10px_30px_rgba(0,0,0,.08)] print:max-w-none print:shadow-none",
                invert && "invert",
              )}
              style={{ transform: `scale(${zoom / 100})` }}
            >
              <FallbackLatexPaper source={mainSource} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Clean, properly styled preview rendered from the active `.tex` document when
 * no native TeX binary is installed. Supports BOTH:
 *  - Deedy OpenFont / two-column LaTeX (`\namesection`, `\begin{minipage}`, `\runsubsection`, `\descript`, `\tightemize`) using real **Lato** font
 *  - Classic single-column `\documentclass{article}` resumes
 */
function FallbackLatexPaper({ source }: { source: string }) {
  const isDeedy = useMemo(
    () => /deedy|\\namesection|\\begin\{minipage\}/i.test(source),
    [source],
  );
  const parsed = useMemo(() => parseLatexForPreview(source), [source]);

  if (isDeedy && parsed.columns && parsed.columns.length >= 2) {
    return (
      <article
        className="text-[#222] antialiased"
        style={{ fontFamily: "var(--font-lato), Lato, system-ui, sans-serif" }}
      >
        {parsed.header && (
          <header className="mb-3.5 border-b border-[#888]/50 pb-2.5 text-center">
            {parsed.header.name && (
              <h1 className="text-[36px] font-light leading-[1.08] tracking-[-0.015em] text-[#111]">
                {parsed.header.name}
              </h1>
            )}
            {parsed.header.lines.map((ln, idx) => (
              <p
                key={idx}
                className="mt-0.5 text-[10.5px] font-normal tracking-[0.01em] text-[#444]"
                dangerouslySetInnerHTML={{ __html: renderInlineLatex(ln) }}
              />
            ))}
          </header>
        )}

        <div className="grid grid-cols-[31%_1fr] gap-6">
          <div className="min-w-0">
            <PreviewBlockList blocks={parsed.columns[0]} deedy />
          </div>
          <div className="min-w-0">
            <PreviewBlockList blocks={parsed.columns[1]} deedy />
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={cx(
        "text-[#141413] antialiased",
        isDeedy ? "" : "font-serif text-[13px] leading-[1.42]",
      )}
      style={isDeedy ? { fontFamily: "var(--font-lato), Lato, system-ui, sans-serif" } : undefined}
    >
      {parsed.header && (
        <header className={cx("mb-3.5 text-center", isDeedy && "border-b border-[#888]/50 pb-2.5")}>
          {parsed.header.name && (
            <h1
              className={
                isDeedy
                  ? "text-[34px] font-light leading-[1.1] tracking-[-0.015em] text-[#111]"
                  : "text-[26px] font-normal tracking-tight [font-variant:small-caps]"
              }
            >
              {parsed.header.name}
            </h1>
          )}
          {parsed.header.lines.map((ln, idx) => (
            <p
              key={idx}
              className="mt-0.5 text-[11px] text-[#444]"
              dangerouslySetInnerHTML={{ __html: renderInlineLatex(ln) }}
            />
          ))}
        </header>
      )}
      <PreviewBlockList blocks={parsed.blocks} deedy={isDeedy} />
    </article>
  );
}

function PreviewBlockList({ blocks, deedy }: { blocks: PreviewBlock[]; deedy: boolean }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.kind === "section") {
          return (
            <h2
              key={i}
              className={
                deedy
                  ? "mb-1.5 mt-3.5 text-[14.5px] font-light uppercase tracking-[0.06em] text-[#6a6a6a] first:mt-0"
                  : "mb-1.5 mt-3.5 border-b border-[#222]/40 pb-0.5 text-[12.5px] font-semibold uppercase tracking-[0.06em]"
              }
            >
              {b.text}
            </h2>
          );
        }
        if (b.kind === "subsection") {
          return (
            <h3
              key={i}
              className={
                deedy
                  ? "mt-2 text-[10.5px] font-bold uppercase tracking-[0.03em] text-[#2b2b2b]"
                  : "mt-2 text-[12.5px] font-semibold"
              }
            >
              <span dangerouslySetInnerHTML={{ __html: renderInlineLatex(b.text) }} />
            </h3>
          );
        }
        if (b.kind === "location") {
          return (
            <p
              key={i}
              className="mt-0.5 text-[10px] font-light text-[#666]"
              dangerouslySetInnerHTML={{ __html: renderInlineLatex(b.text) }}
            />
          );
        }
        if (b.kind === "list") {
          return (
            <ul
              key={i}
              className={
                deedy
                  ? "my-1 list-disc space-y-0.5 pl-4 text-[10.5px] leading-[1.36] text-[#222]"
                  : "my-1 list-disc space-y-0.5 pl-5 text-[12px] leading-[1.38]"
              }
            >
              {b.items.map((it, j) => (
                <li key={j} dangerouslySetInnerHTML={{ __html: renderInlineLatex(it) }} />
              ))}
            </ul>
          );
        }
        if (b.kind === "row") {
          return (
            <div
              key={i}
              className={
                deedy
                  ? "mt-2 flex items-baseline justify-between gap-2 text-[10.5px] leading-[1.3]"
                  : "mt-2 flex items-baseline justify-between gap-4 text-[12px]"
              }
            >
              <span dangerouslySetInnerHTML={{ __html: renderInlineLatex(b.left) }} />
              <span className="shrink-0 text-[#555]" dangerouslySetInnerHTML={{ __html: renderInlineLatex(b.right) }} />
            </div>
          );
        }
        return (
          <p
            key={i}
            className={deedy ? "my-0.5 text-[10.5px] leading-[1.34] text-[#333]" : "my-0.5 text-[12px]"}
            dangerouslySetInnerHTML={{ __html: renderInlineLatex(b.text) }}
          />
        );
      })}
    </>
  );
}

type PreviewBlock =
  | { kind: "section"; text: string }
  | { kind: "subsection"; text: string }
  | { kind: "location"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "row"; left: string; right: string }
  | { kind: "paragraph"; text: string };

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderInlineLatex(raw: string): string {
  return escapeHtml(raw)
    .replace(/\\href\{([^}]*)\}\{([^}]*)\}/g, '<a href="$1" target="_blank" rel="noreferrer" class="text-[#222] hover:underline">$2</a>')
    .replace(/\\textbf\{([^}]*)\}/g, '<strong class="font-bold text-[#111]">$1</strong>')
    .replace(/\\(?:textit|emph)\{([^}]*)\}/g, "<em>$1</em>")
    .replace(/\\textsc\{([^}]*)\}/g, '<span class="[font-variant:small-caps]">$1</span>')
    .replace(/\\descript\{([^}]*)\}/g, '<span class="font-normal text-[#444]">$1</span>')
    .replace(/\\runsubsection\{([^}]*)\}/g, '<strong class="font-bold uppercase tracking-[0.02em] text-[#111]">$1</strong>')
    .replace(/\\location\{([^}]*)\}/g, '<span class="text-[#666]">$1</span>')
    .replace(/\\textbullet/g, "•")
    .replace(/\\&amp;/g, "&amp;")
    .replace(/\\%/g, "%")
    .replace(/\\_/g, "_")
    .replace(/\\\$/g, "$")
    .replace(/\$\|\$/g, " <span class='px-1 text-[#999]'>|</span> ")
    .replace(/\\quad/g, " ")
    .replace(/\\\\/g, "")
    .replace(/--/g, "–")
    .replace(/\\(?:small|large|Large|huge|Huge|vspace\{[^}]*\}|hspace\{[^}]*\}|fa\w+|sectionsep|raggedright|noindent)\s*/g, "")
    .replace(/[{}]/g, "")
    .trim();
}

function parseBlockStream(src: string): PreviewBlock[] {
  const blocks: PreviewBlock[] = [];
  const lines = src.split(/\r?\n/);
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].replace(/(^|[^\\])%.*$/, "$1").trim();
    if (!trimmed) {
      i++;
      continue;
    }

    const sec = trimmed.match(/^\\section\*?\{([^}]*)\}/);
    if (sec) {
      blocks.push({ kind: "section", text: sec[1] });
      i++;
      continue;
    }

    const sub = trimmed.match(/^\\(?:subsection|runsubsection)\*?\{([^}]*)\}(.*)$/);
    if (sub) {
      const rest = sub[2].trim();
      blocks.push({ kind: "subsection", text: rest ? `${sub[1]} ${rest}` : sub[1] });
      i++;
      continue;
    }

    const loc = trimmed.match(/^\\location\{([^}]*)\}/);
    if (loc) {
      blocks.push({ kind: "location", text: loc[1] });
      i++;
      continue;
    }

    if (
      trimmed.startsWith("\\begin{itemize}") ||
      trimmed.startsWith("\\begin{enumerate}") ||
      trimmed.startsWith("\\begin{tightemize}")
    ) {
      const items: string[] = [];
      i++;
      while (
        i < lines.length &&
        !lines[i].includes("\\end{itemize}") &&
        !lines[i].includes("\\end{enumerate}") &&
        !lines[i].includes("\\end{tightemize}")
      ) {
        const line = lines[i].replace(/(^|[^\\])%.*$/, "$1").trim();
        if (line.startsWith("\\item")) {
          items.push(line.replace(/^\\item\s*/, ""));
        } else if (line && items.length > 0) {
          items[items.length - 1] += " " + line;
        }
        i++;
      }
      i++;
      if (items.length > 0) blocks.push({ kind: "list", items });
      continue;
    }

    if (/^\\(?:begin|end)\{(?:minipage|document)\}|^\\vspace|^\\hfill$|^\\sectionsep$/.test(trimmed)) {
      i++;
      continue;
    }

    if (trimmed.includes("\\hfill")) {
      const [left, ...rest] = trimmed.split("\\hfill");
      blocks.push({ kind: "row", left: left.trim(), right: rest.join(" ").trim() });
      i++;
      continue;
    }

    blocks.push({ kind: "paragraph", text: trimmed });
    i++;
  }

  return blocks;
}

/** Extract brace-balanced arguments for `\namesection{name}{contact}`. */
function extractNamesection(body: string): {
  header: { name: string; lines: string[] } | null;
  rest: string;
} {
  const idx = body.indexOf("\\namesection");
  if (idx === -1) return { header: null, rest: body };

  const readGroup = (start: number): { content: string; end: number } | null => {
    let i = start;
    while (i < body.length && /\s/.test(body[i])) i++;
    if (body[i] !== "{") return null;
    let depth = 0;
    const begin = i + 1;
    for (; i < body.length; i++) {
      if (body[i] === "\\" && i + 1 < body.length) {
        i++;
        continue;
      }
      if (body[i] === "{") depth++;
      else if (body[i] === "}") {
        depth--;
        if (depth === 0) return { content: body.slice(begin, i), end: i + 1 };
      }
    }
    return null;
  };

  const g1 = readGroup(idx + "\\namesection".length);
  if (!g1) return { header: null, rest: body };
  const g2 = readGroup(g1.end);
  const contactLines = g2
    ? g2.content
        .replace(/(^|[^\\])%.*$/gm, "$1")
        .split(/\\\\/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return {
    header: { name: g1.content.trim(), lines: contactLines },
    rest: body.slice(0, idx) + body.slice(g2 ? g2.end : g1.end),
  };
}

function parseLatexForPreview(source: string): {
  header: { name: string; lines: string[] } | null;
  blocks: PreviewBlock[];
  columns: PreviewBlock[][] | null;
} {
  const start = source.indexOf("\\begin{document}");
  const end = source.lastIndexOf("\\end{document}");
  let body = start >= 0 ? source.slice(start + "\\begin{document}".length, end > start ? end : undefined) : source;
  let header: { name: string; lines: string[] } | null = null;

  // Try Deedy \namesection{name}{contact}
  const ns = extractNamesection(body);
  if (ns.header) {
    header = ns.header;
    body = ns.rest;
  } else {
    // Fallback to \begin{center}...\end{center}
    body = body.replace(/\\begin\{center\}([\s\S]*?)\\end\{center\}/, (_m, inner: string) => {
      const parts = inner
        .split(/\\\\/)
        .map((s) =>
          s
            .replace(/\\(?:Huge|scshape|small|vspace\{[^}]*\})/g, "")
            .trim(),
        )
        .filter(Boolean);
      if (parts.length > 0) {
        header = {
          name: parts[0].replace(/[{}]/g, "").trim(),
          lines: parts.slice(1),
        };
      }
      return "";
    });
  }

  // Detect two-column minipage blocks
  const miniRe = /\\begin\{minipage\}(?:\[[^\]]*\])?\{[^}]*\}([\s\S]*?)\\end\{minipage\}/g;
  const miniMatches = [...body.matchAll(miniRe)];
  if (miniMatches.length >= 2) {
    return {
      header,
      blocks: [],
      columns: miniMatches.map((m) => parseBlockStream(m[1])),
    };
  }

  return {
    header,
    blocks: parseBlockStream(body),
    columns: null,
  };
}
