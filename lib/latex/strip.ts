/**
 * Strip LaTeX commands down to plain readable text so VDSA's job-match scorer
 * (`lib/match.ts`) can score LaTeX resumes accurately.
 */
export function stripLatex(source: string): string {
  return source
    // Remove comments
    .replace(/(^|[^\\])%.*$/gm, "$1")
    // Drop preamble before \begin{document}
    .replace(/^[\s\S]*?\\begin\{document\}/, "")
    .replace(/\\end\{document\}[\s\S]*$/, "")
    // Keep visible text of \href{url}{text}
    .replace(/\\href\{[^}]*\}\{([^}]*)\}/g, "$1")
    // Convert escaped symbols
    .replace(/\\&/g, "&")
    .replace(/\\%/g, "%")
    .replace(/\\_/g, "_")
    .replace(/\\#/g, "#")
    .replace(/\\\$/g, "$")
    // Replace line breaks and bullets
    .replace(/\\\\/g, "\n")
    .replace(/\\item\b/g, "\n- ")
    // Remove environment markers
    .replace(/\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?/g, "\n")
    // Unwrap formatting commands
    .replace(/\\(?:textbf|textit|emph|textsc|underline|section|subsection|subsubsection|namesection|runsubsection|descript|location|small|large|Large|huge|Huge)\*?\s*/g, " ")
    // Drop remaining control sequences
    .replace(/\\[a-zA-Z]+(?:\[[^\]]*\])?/g, " ")
    // Drop braces and collapse whitespace
    .replace(/[{}]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
