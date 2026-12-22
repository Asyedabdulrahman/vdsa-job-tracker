/**
 * Extract a live hierarchical outline from a LaTeX document.
 * Supports standard commands (\part, \section, \subsection, \subsubsection)
 * and common resume template commands (\namesection, \runsubsection, \descript).
 */

export interface OutlineItem {
  id: string;
  level: 0 | 1 | 2 | 3;
  title: string;
  line: number;
  command: string;
}

const HEADING_RE = /\\(part|section|subsection|subsubsection|namesection|runsubsection)\*?\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g;

const LEVEL_MAP: Record<string, 0 | 1 | 2 | 3> = {
  part: 0,
  namesection: 0,
  section: 1,
  subsection: 2,
  runsubsection: 2,
  subsubsection: 3,
};

function cleanHeading(raw: string): string {
  return raw
    .replace(/\\&/g, "&")
    .replace(/\\%/g, "%")
    .replace(/\\_/g, "_")
    .replace(/\\(?:textbf|textit|emph|textsc|large|Large|huge|Huge|small|color\{[^}]*\})\s*\{?([^}]*)\}?/g, "$1")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseOutline(source: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  const lines = source.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    // Strip unescaped LaTeX comments before matching.
    const line = rawLine.replace(/(^|[^\\])%.*$/, "$1");
    HEADING_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = HEADING_RE.exec(line)) !== null) {
      const command = m[1];
      const title = cleanHeading(m[2]);
      if (!title) continue;
      items.push({
        id: `${i + 1}-${m.index}-${command}`,
        level: LEVEL_MAP[command] ?? 1,
        title,
        line: i + 1,
        command,
      });
    }
  }
  return items;
}
