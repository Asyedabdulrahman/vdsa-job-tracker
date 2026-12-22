/**
 * Starter LaTeX resume templates for new projects.
 */
export interface LatexTemplate {
  id: string;
  name: string;
  description: string;
  mainFilePath: string;
  files: Array<{ path: string; content: string }>;
}

export const CLASSIC_TEMPLATE: LatexTemplate = {
  id: "classic",
  name: "Classic Single Column",
  description: "ATS-friendly single-column layout using standard LaTeX article class.",
  mainFilePath: "main.tex",
  files: [
    {
      path: "main.tex",
      content: `\\documentclass[letterpaper,10pt]{article}
\\usepackage[margin=0.6in]{geometry}
\\usepackage[hidelinks]{hyperref}
\\usepackage{enumitem}
\\usepackage{titlesec}
\\pagestyle{empty}
\\setlength{\\parindent}{0pt}
\\titleformat{\\section}{\\large\\scshape\\raggedright}{}{0em}{}[\\titlerule]
\\titlespacing{\\section}{0pt}{10pt}{6pt}
\\setlist[itemize]{leftmargin=0.18in, itemsep=2pt, topsep=2pt}

\\begin{document}

\\begin{center}
  {\\Huge\\scshape Your Name} \\\\ \\vspace{3pt}
  \\small \\href{mailto:you@example.com}{you@example.com} $|$ +91 98765 43210 $|$ Bengaluru, India $|$
  \\href{https://github.com/yourhandle}{GitHub} $|$
  \\href{https://linkedin.com/in/yourhandle}{LinkedIn}
\\end{center}

\\section{Experience}
\\textbf{Software Engineer} \\hfill Jan 2024 -- Present \\\\
\\textit{Acme Corp} \\hfill \\textit{Bengaluru, India}
\\begin{itemize}
  \\item Built a real-time analytics API using Next.js, TypeScript, and PostgreSQL, reducing p95 latency by 45\\%.
  \\item Automated CI/CD deployment pipelines and added end-to-end test coverage across core user workflows.
\\end{itemize}

\\section{Projects}
\\textbf{Project Name} $|$ \\textit{React, Node.js, Redis} \\hfill 2024
\\begin{itemize}
  \\item Designed and shipped a collaborative web tool used by 500+ active users.
\\end{itemize}

\\section{Education}
\\textbf{University Name} \\hfill 2020 -- 2024 \\\\
\\textit{B.Tech in Computer Science (CGPA: 8.5)} \\hfill \\textit{India}

\\section{Technical Skills}
\\begin{itemize}[leftmargin=0in, label={}]
  \\item \\textbf{Languages:} TypeScript, JavaScript, Python, Java, SQL
  \\item \\textbf{Frameworks:} React, Next.js, Node.js, Express, Tailwind CSS
  \\item \\textbf{Tools:} PostgreSQL, Redis, Docker, Git, Linux
\\end{itemize}

\\end{document}
`,
    },
  ],
};

export const DEEDY_LITE_TEMPLATE: LatexTemplate = {
  id: "deedy-lite",
  name: "Two-Column (Deedy Style)",
  description: "Two-column modern resume layout inspired by Deedy Resume.",
  mainFilePath: "main.tex",
  files: [
    {
      path: "main.tex",
      content: `\\documentclass[letterpaper,10pt]{article}
\\usepackage[margin=0.45in]{geometry}
\\usepackage[hidelinks]{hyperref}
\\usepackage{enumitem}
\\usepackage{titlesec}
\\pagestyle{empty}
\\setlength{\\parindent}{0pt}
\\titleformat{\\section}{\\small\\bfseries\\uppercase}{}{0em}{}[\\titlerule]
\\titlespacing{\\section}{0pt}{8pt}{4pt}
\\setlist[itemize]{leftmargin=0.14in, itemsep=1pt, topsep=2pt}

\\begin{document}

\\begin{center}
  {\\Huge Your Name} \\\\ \\vspace{3pt}
  \\small \\href{mailto:you@example.com}{you@example.com} $|$ +91 98765 43210 $|$
  \\href{https://github.com/yourhandle}{GitHub} $|$
  \\href{https://linkedin.com/in/yourhandle}{LinkedIn} $|$ Chennai, India
\\end{center}
\\vspace{4pt}

\\begin{minipage}[t]{0.31\\textwidth}
\\section{Education}
\\textbf{College Name} \\\\
B.E. Computer Science \\\\
2020 -- 2024 $|$ GPA: 8.5

\\section{Links}
GitHub: yourhandle \\\\
LinkedIn: yourhandle

\\section{Skills}
\\textbf{Languages} \\\\
TypeScript, Java, Python, SQL \\\\ \\vspace{3pt}
\\textbf{Frameworks} \\\\
React, Next.js, Node.js \\\\ \\vspace{3pt}
\\textbf{Databases} \\\\
PostgreSQL, Redis
\\end{minipage}
\\hfill
\\begin{minipage}[t]{0.65\\textwidth}
\\section{Experience}
\\textbf{Company Name $|$ SDE} \\hfill 2024 -- Present \\\\
\\begin{itemize}
  \\item Delivered high-throughput telemetry dashboards using Next.js and PostgreSQL.
  \\item Cut query latency by 60\\% via SQL indexing and Redis caching.
\\end{itemize}

\\section{Projects}
\\textbf{Project Title} \\hfill 2024 \\\\
\\begin{itemize}
  \\item Built an open-source developer tool with zero runtime dependencies.
\\end{itemize}
\\end{minipage}

\\end{document}
`,
    },
  ],
};

export const LATEX_TEMPLATES: LatexTemplate[] = [CLASSIC_TEMPLATE, DEEDY_LITE_TEMPLATE];
