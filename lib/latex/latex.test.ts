import { describe, expect, it } from "vitest";
import { lintLatexSource, parseTexLog } from "./diagnostics";
import { parseOutline } from "./outline";
import { isBinaryPath, isSubPath, normalizeProjectPath } from "./paths";
import { stripLatex } from "./strip";
import { texToVisualBlocks, visualBlocksToTex } from "./visualModel";

describe("latex/paths", () => {
  it("normalizes safe relative paths", () => {
    expect(normalizeProjectPath("fonts\\Lato.ttf")).toBe("fonts/Lato.ttf");
    expect(normalizeProjectPath("/sections//exp.tex/")).toBe("sections/exp.tex");
  });

  it("rejects traversal and invalid segments", () => {
    expect(() => normalizeProjectPath("../secret.txt")).toThrow();
    expect(() => normalizeProjectPath("a/../b.tex")).toThrow();
    expect(() => normalizeProjectPath("")).toThrow();
  });

  it("classifies binary vs text paths and subpaths", () => {
    expect(isBinaryPath("sample.png")).toBe(true);
    expect(isBinaryPath("main.tex")).toBe(false);
    expect(isBinaryPath("deedy.cls")).toBe(false);
    expect(isSubPath("fonts/Lato.ttf", "fonts")).toBe(true);
    expect(isSubPath("fonts-old/a.ttf", "fonts")).toBe(false);
  });
});

describe("latex/outline", () => {
  it("extracts headings ignoring commented lines", () => {
    const src = [
      "\\begin{document}",
      "% \\section{Ignored}",
      "\\namesection{Syed Abdul}",
      "\\section{Experience}",
      "\\subsection{Enarxi}",
      "\\end{document}",
    ].join("\n");
    const items = parseOutline(src);
    expect(items.map((i) => [i.command, i.title, i.line])).toEqual([
      ["namesection", "Syed Abdul", 3],
      ["section", "Experience", 4],
      ["subsection", "Enarxi", 5],
    ]);
  });
});

describe("latex/diagnostics", () => {
  it("parses file-line-error and warnings from TeX logs", () => {
    const log = [
      "(./main.tex",
      "main.tex:12: Undefined control sequence.",
      "LaTeX Warning: Reference `fig:x' undefined on input line 20.",
      "Overfull \\hbox (5.2pt too wide) in paragraph at lines 30--31",
    ].join("\n");
    const diags = parseTexLog(log);
    expect(diags).toHaveLength(3);
    expect(diags[0]).toMatchObject({ severity: "error", file: "main.tex", line: 12 });
    expect(diags[1]).toMatchObject({ severity: "warning", line: 20 });
    expect(diags[2]).toMatchObject({ severity: "warning", line: 30 });
  });

  it("detects mismatched environments in static lint", () => {
    const src = "\\begin{itemize}\n\\item One\n\\end{enumerate}";
    const diags = lintLatexSource(src);
    expect(diags.some((d) => d.severity === "error" && d.line === 3)).toBe(true);
  });
});

describe("latex/strip", () => {
  it("removes preamble and keeps readable content for job matching", () => {
    const src = "\\documentclass{article}\n\\begin{document}\n\\section{Skills}\n\\textbf{TypeScript}, PostgreSQL & Redis\n\\end{document}";
    const text = stripLatex(src);
    expect(text).toContain("TypeScript");
    expect(text).toContain("PostgreSQL");
    expect(text).not.toContain("documentclass");
  });
});

describe("latex/visualModel", () => {
  it("round-trips headings and lists cleanly", () => {
    const src = [
      "\\documentclass{article}",
      "\\begin{document}",
      "\\section{Experience}",
      "\\begin{itemize}",
      "  \\item Built API",
      "  \\item Shipped UI",
      "\\end{itemize}",
      "\\end{document}",
    ].join("\n");
    const blocks = texToVisualBlocks(src);
    expect(blocks.some((b) => b.kind === "heading" && b.text === "Experience")).toBe(true);
    expect(blocks.some((b) => b.kind === "list" && b.items.length === 2)).toBe(true);
    const out = visualBlocksToTex(blocks);
    expect(out).toContain("\\section{Experience}");
    expect(out).toContain("\\item Built API");
    expect(out).toContain("\\end{document}");
  });
});
