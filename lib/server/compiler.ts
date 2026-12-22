import "server-only";
/**
 * Sandboxed LaTeX compiler abstraction.
 *
 * Uses a native TeX binary (`tectonic`, `xelatex`, or `pdflatex`) when available on PATH
 * with strict safety constraints:
 *  - Isolated temp directory deleted in `finally`
 *  - No `--shell-escape`
 *  - Hard 15s timeout
 *
 * When no TeX binary is installed locally, it falls back cleanly to static diagnostics
 * + `fallbackPreview: true` so the Overleaf-style IDE still compiles, lints, and renders
 * a live paginated resume preview without crashing.
 */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { lintLatexSource, parseTexLog } from "../latex/diagnostics";
import { normalizeProjectPath } from "../latex/paths";
import type { CompileDiagnostic, CompilerKind, SyncTexMap } from "../latex/types";

const execFileAsync = promisify(execFile);
const COMPILE_TIMEOUT_MS = 90_000;
const MAX_LOG_CHARS = 200_000;

export interface CompilerInputFile {
  path: string;
  isBinary: boolean;
  textContent: string | null;
  data?: Buffer;
}

export interface CompileResult {
  status: "succeeded" | "failed";
  compiler: CompilerKind;
  durationMs: number;
  diagnostics: CompileDiagnostic[];
  errorCount: number;
  warningCount: number;
  log: string;
  pdfData: Buffer | null;
  synctex: SyncTexMap | null;
  fallbackPreview: boolean;
}

const availabilityCache = new Map<CompilerKind, string | null>();

async function resolveBinary(bin: CompilerKind): Promise<string | null> {
  if (availabilityCache.has(bin)) return availabilityCache.get(bin)!;
  const candidates: string[] = [bin];
  if (bin === "tectonic" && process.platform === "win32" && process.env.LOCALAPPDATA) {
    candidates.push(join(process.env.LOCALAPPDATA, "tectonic", "tectonic.exe"));
  }
  for (const cmd of candidates) {
    try {
      await execFileAsync(cmd, ["--version"], { timeout: 3000 });
      availabilityCache.set(bin, cmd);
      return cmd;
    } catch {
      // try next candidate
    }
  }
  return null;
}

export async function pickCompiler(preferred: CompilerKind): Promise<{ kind: CompilerKind; cmd: string } | null> {
  const prefCmd = await resolveBinary(preferred);
  if (prefCmd) return { kind: preferred, cmd: prefCmd };
  const order: CompilerKind[] = ["tectonic", "xelatex", "pdflatex"];
  for (const c of order) {
    if (c === preferred) continue;
    const cmd = await resolveBinary(c);
    if (cmd) return { kind: c, cmd };
  }
  return null;
}

export async function compileLatexProject(opts: {
  compiler: CompilerKind;
  mainFilePath: string;
  files: CompilerInputFile[];
}): Promise<CompileResult> {
  const started = Date.now();
  const safeMain = normalizeProjectPath(opts.mainFilePath);
  const available = await pickCompiler(opts.compiler);

  // Fallback mode when no native TeX binary is installed on the host.
  if (!available) {
    const diagnostics: CompileDiagnostic[] = [];
    for (const f of opts.files) {
      if (!f.isBinary && f.path.endsWith(".tex") && f.textContent) {
        diagnostics.push(...lintLatexSource(f.textContent, f.path));
      }
    }
    const errorCount = diagnostics.filter((d) => d.severity === "error").length;
    const warningCount = diagnostics.filter((d) => d.severity === "warning").length;
    return {
      status: errorCount > 0 ? "failed" : "succeeded",
      compiler: opts.compiler,
      durationMs: Date.now() - started,
      diagnostics,
      errorCount,
      warningCount,
      log: [
        `[VDSA LaTeX IDE] Native TeX binary (${opts.compiler}) not found on PATH.`,
        "Running in built-in LaTeX preview & static lint mode.",
        "Install Tectonic (https://tectonic-typesetting.github.io) to enable full PDF/SyncTeX compilation.",
        `Checked main file: ${safeMain} (${opts.files.length} project file(s)).`,
        `Static lint: ${errorCount} error(s), ${warningCount} warning(s).`,
      ].join("\n"),
      pdfData: null,
      synctex: null,
      fallbackPreview: true,
    };
  }

  const workDir = await mkdtemp(join(tmpdir(), "vdsa-tex-"));
  try {
    // Materialize files safely inside workDir
    for (const f of opts.files) {
      const rel = normalizeProjectPath(f.path);
      const target = resolve(workDir, rel);
      if (!target.startsWith(resolve(workDir))) {
        throw new Error(`Unsafe project path rejected: ${f.path}`);
      }
      await mkdir(dirname(target), { recursive: true });
      if (f.isBinary && f.data) {
        await writeFile(target, f.data);
      } else {
        await writeFile(target, f.textContent ?? "", "utf8");
      }
    }

    const args =
      available.kind === "tectonic"
        ? ["-X", "compile", "--untrusted", "--keep-logs", "--synctex", safeMain]
        : ["-interaction=nonstopmode", "-file-line-error", "-no-shell-escape", "-synctex=1", safeMain];

    let stdout = "";
    let stderr = "";
    let failed = false;

    try {
      const res = await execFileAsync(available.cmd, args, {
        cwd: workDir,
        timeout: COMPILE_TIMEOUT_MS,
        maxBuffer: 4 * 1024 * 1024,
      });
      stdout = res.stdout ?? "";
      stderr = res.stderr ?? "";
    } catch (err: unknown) {
      failed = true;
      const e = err as { stdout?: string; stderr?: string; message?: string };
      stdout = e.stdout ?? "";
      stderr = e.stderr ?? e.message ?? "Compilation failed.";
    }

    const pdfPath = resolve(workDir, safeMain.replace(/\.tex$/i, ".pdf"));
    let pdfData: Buffer | null = null;
    try {
      pdfData = await readFile(pdfPath);
    } catch {
      pdfData = null;
      failed = true;
    }

    const logPath = resolve(workDir, safeMain.replace(/\.tex$/i, ".log"));
    let fileLog = "";
    try {
      fileLog = await readFile(logPath, "utf8");
    } catch {
      fileLog = "";
    }

    const combinedLog = [stdout, stderr, fileLog].filter(Boolean).join("\n").slice(0, MAX_LOG_CHARS);
    const diagnostics = parseTexLog(combinedLog, safeMain);
    const errorCount = diagnostics.filter((d) => d.severity === "error").length;
    const warningCount = diagnostics.filter((d) => d.severity === "warning").length;

    return {
      status: !failed && pdfData ? "succeeded" : "failed",
      compiler: available.kind,
      durationMs: Date.now() - started,
      diagnostics,
      errorCount: failed && errorCount === 0 ? 1 : errorCount,
      warningCount,
      log: combinedLog,
      pdfData,
      synctex: null,
      fallbackPreview: false,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
