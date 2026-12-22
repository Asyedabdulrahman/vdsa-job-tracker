/**
 * Parse TeX / Tectonic logs into structured diagnostics, plus a fast static checker
 * so users get instant inline lint markers while typing before recompiling.
 */
import type { CompileDiagnostic } from "./types";

export function parseTexLog(log: string, fallbackFile = "main.tex"): CompileDiagnostic[] {
  const out: CompileDiagnostic[] = [];
  const lines = log.split(/\r?\n/);
  let currentFile = fallbackFile;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Track active file loosely from TeX output lines like `(./main.tex`
    const fileMatch = line.match(/\(\.?\/?([\w\-./]+\.(?:tex|cls|sty|bib))/);
    if (fileMatch) currentFile = fileMatch[1];

    // Standard file:line:error format (tectonic / pdflatex -file-line-error)
    const fle = line.match(/^([^:\n]+\.(?:tex|cls|sty|bib)):(\d+):\s*(.+)$/);
    if (fle) {
      out.push({
        severity: "error",
        file: fle[1].replace(/^\.\//, ""),
        line: Number(fle[2]),
        message: fle[3].trim(),
        raw: line,
      });
      continue;
    }

    // Classic `! Error message` followed by `l.42 ...`
    if (line.startsWith("! ")) {
      const message = line.slice(2).trim();
      let errLine = 1;
      for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
        const lm = lines[j].match(/^l\.(\d+)/);
        if (lm) {
          errLine = Number(lm[1]);
          break;
        }
      }
      out.push({
        severity: "error",
        file: currentFile,
        line: errLine,
        message,
        raw: line,
      });
      continue;
    }

    // LaTeX / Package / Class warnings
    if (/^(?:LaTeX|Package|Class)(?:\s+[\w\-]+)?\s+Warning:/i.test(line)) {
      const lm = line.match(/on input line (\d+)/i);
      out.push({
        severity: "warning",
        file: currentFile,
        line: lm ? Number(lm[1]) : 1,
        message: line.trim(),
        raw: line,
      });
      continue;
    }

    // Overfull / Underfull hbox warnings
    const box = line.match(/^(Overfull|Underfull)\s+\\([hv]box).*?at lines?\s+(\d+)/i);
    if (box) {
      out.push({
        severity: "warning",
        file: currentFile,
        line: Number(box[3]),
        message: line.trim(),
        raw: line,
      });
    }
  }

  return out;
}

/**
 * Lightweight static LaTeX checker for instant editor feedback (unbalanced braces,
 * mismatched \begin{env} / \end{env}).
 */
export function lintLatexSource(source: string, file = "main.tex"): CompileDiagnostic[] {
  const diags: CompileDiagnostic[] = [];
  const lines = source.split(/\r?\n/);
  const braceStack: number[] = [];
  const envStack: Array<{ name: string; line: number }> = [];

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    // Strip unescaped comments
    const line = lines[i].replace(/(^|[^\\])%.*$/, "$1");

    // Track braces
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === "\\" && c + 1 < line.length) {
        c++;
        continue;
      }
      if (ch === "{") braceStack.push(lineNo);
      else if (ch === "}") {
        if (braceStack.length === 0) {
          diags.push({ severity: "error", file, line: lineNo, message: 'Unexpected closing brace "}".' });
        } else {
          braceStack.pop();
        }
      }
    }

    // Track \begin{...} / \end{...}
    const envRe = /\\(begin|end)\{([^}]+)\}/g;
    let m: RegExpExecArray | null;
    while ((m = envRe.exec(line)) !== null) {
      const kind = m[1];
      const name = m[2].trim();
      if (kind === "begin") {
        envStack.push({ name, line: lineNo });
      } else {
        const last = envStack[envStack.length - 1];
        if (!last) {
          diags.push({ severity: "error", file, line: lineNo, message: `\\end{${name}} without matching \\begin{${name}}.` });
        } else if (last.name !== name) {
          diags.push({
            severity: "error",
            file,
            line: lineNo,
            message: `\\end{${name}} does not match open \\begin{${last.name}} (line ${last.line}).`,
          });
        } else {
          envStack.pop();
        }
      }
    }
  }

  for (const unclosedLine of braceStack.slice(0, 5)) {
    diags.push({ severity: "warning", file, line: unclosedLine, message: 'Unclosed opening brace "{".' });
  }
  for (const env of envStack.slice(0, 5)) {
    diags.push({ severity: "error", file, line: env.line, message: `Unclosed \\begin{${env.name}} environment.` });
  }

  return diags;
}
