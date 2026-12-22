/**
 * Block-based Code <-> Visual editor model.
 * Parses common LaTeX constructs into editable visual blocks while preserving
 * preamble, document end, and custom macros verbatim as raw passthrough blocks.
 */

export type VisualBlock =
  | { id: string; kind: "preamble"; raw: string }
  | { id: string; kind: "heading"; level: 1 | 2 | 3; command: string; text: string }
  | { id: string; kind: "list"; ordered: boolean; items: string[] }
  | { id: string; kind: "paragraph"; text: string }
  | { id: string; kind: "raw"; raw: string }
  | { id: string; kind: "footer"; raw: string };

let bid = 0;
const nextId = () => `vb-${++bid}`;

export function texToVisualBlocks(source: string): VisualBlock[] {
  bid = 0;
  const blocks: VisualBlock[] = [];
  const docStart = source.indexOf("\\begin{document}");
  const docEnd = source.lastIndexOf("\\end{document}");

  if (docStart === -1 || docEnd === -1 || docEnd < docStart) {
    return [{ id: nextId(), kind: "raw", raw: source }];
  }

  const preambleEnd = docStart + "\\begin{document}".length;
  blocks.push({ id: nextId(), kind: "preamble", raw: source.slice(0, preambleEnd) });

  const body = source.slice(preambleEnd, docEnd);
  const footer = source.slice(docEnd);

  const lines = body.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Comment lines or complex environments stay raw
    if (trimmed.startsWith("%")) {
      blocks.push({ id: nextId(), kind: "raw", raw: line });
      i++;
      continue;
    }

    // Section / Subsection headings
    const hm = trimmed.match(/^\\(section|subsection|subsubsection)\*?\s*\{([^}]*)\}$/);
    if (hm) {
      const command = hm[1];
      const level = command === "section" ? 1 : command === "subsection" ? 2 : 3;
      blocks.push({ id: nextId(), kind: "heading", level, command, text: hm[2] });
      i++;
      continue;
    }

    // itemize / enumerate lists
    const lm = trimmed.match(/^\\begin\{(itemize|enumerate)\}(?:\[[^\]]*\])?$/);
    if (lm) {
      const env = lm[1];
      const items: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(`\\end{${env}}`)) {
        const it = lines[i].trim();
        if (it.startsWith("\\item")) {
          items.push(it.replace(/^\\item\s*/, ""));
        } else if (it && items.length > 0) {
          items[items.length - 1] += " " + it;
        }
        i++;
      }
      i++; // skip \end{env}
      blocks.push({ id: nextId(), kind: "list", ordered: env === "enumerate", items: items.length ? items : [""] });
      continue;
    }

    // Custom environments (\begin{center}, \begin{minipage}, etc.) stay raw
    const em = trimmed.match(/^\\begin\{([^}]+)\}/);
    if (em) {
      const env = em[1];
      const chunk: string[] = [line];
      let depth = 1;
      i++;
      while (i < lines.length && depth > 0) {
        const cur = lines[i];
        if (cur.includes(`\\begin{${env}}`)) depth++;
        if (cur.includes(`\\end{${env}}`)) depth--;
        chunk.push(cur);
        i++;
      }
      blocks.push({ id: nextId(), kind: "raw", raw: chunk.join("\n") });
      continue;
    }

    // Raw command-heavy lines stay raw for lossless editing
    if (trimmed.startsWith("\\namesection") || trimmed.startsWith("\\vspace") || trimmed.startsWith("\\hfill")) {
      blocks.push({ id: nextId(), kind: "raw", raw: line });
      i++;
      continue;
    }

    // Regular paragraph line
    blocks.push({ id: nextId(), kind: "paragraph", text: line });
    i++;
  }

  blocks.push({ id: nextId(), kind: "footer", raw: footer });
  return blocks;
}

export function visualBlocksToTex(blocks: VisualBlock[]): string {
  const parts: string[] = [];
  for (const b of blocks) {
    switch (b.kind) {
      case "preamble":
      case "footer":
        parts.push(b.raw);
        break;
      case "heading":
        parts.push(`\n\\${b.command}{${b.text}}\n`);
        break;
      case "list": {
        const env = b.ordered ? "enumerate" : "itemize";
        const body = b.items.map((it) => `  \\item ${it}`).join("\n");
        parts.push(`\\begin{${env}}\n${body}\n\\end{${env}}\n`);
        break;
      }
      case "paragraph":
        parts.push(`${b.text}\n`);
        break;
      case "raw":
        parts.push(`${b.raw}\n`);
        break;
    }
  }
  return parts.join("\n").replace(/\n{3,}/g, "\n\n");
}
