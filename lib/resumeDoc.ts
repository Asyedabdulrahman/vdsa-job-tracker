/**
 * The resume builder's document: structured data, not free text, so it can be edited section
 * by section, scored against a job, rendered as a classic one-column resume and exported to PDF
 * or LaTeX.
 */
import { findSkills, normalizeSkills } from "./skills";

export interface ResumeLink {
  label: string;
  url: string;
}

export interface ResumeBullet {
  id: string;
  text: string;
}

export interface ResumeItem {
  id: string;
  /** Experience: role · Project: name · Education: school · Skills: group name ("Languages"). */
  heading: string;
  /** Experience: company · Project: tech used · Education: degree. */
  subheading: string;
  /** Dates, e.g. "Jan 2023 – Present". */
  meta: string;
  location: string;
  bullets: ResumeBullet[];
  /** Skills: comma-separated list. Other kinds leave it empty. */
  text: string;
}

export type SectionKind = "experience" | "projects" | "education" | "skills" | "achievements" | "custom";

export interface ResumeSection {
  id: string;
  kind: SectionKind;
  title: string;
  items: ResumeItem[];
}

export interface ResumeDoc {
  version: 1;
  header: {
    name: string;
    title: string;
    email: string;
    phone: string;
    location: string;
    links: ResumeLink[];
  };
  summary: string;
  sections: ResumeSection[];
}

export const SECTION_TITLES: Record<SectionKind, string> = {
  experience: "Experience",
  projects: "Projects",
  education: "Education",
  skills: "Technical Skills",
  achievements: "Achievements",
  custom: "Section",
};

let counter = 0;
export function rid(prefix = "x"): string {
  counter = (counter + 1) % 1_000_000;
  const rand = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}${rand}${counter.toString(36)}`;
}

export function emptyItem(kind: SectionKind): ResumeItem {
  return { id: rid("i"), heading: "", subheading: "", meta: "", location: "", bullets: kind === "skills" ? [] : [{ id: rid("b"), text: "" }], text: "" };
}

export function emptySection(kind: SectionKind): ResumeSection {
  return { id: rid("s"), kind, title: SECTION_TITLES[kind], items: [emptyItem(kind)] };
}

export function emptyDoc(): ResumeDoc {
  return {
    version: 1,
    header: { name: "", title: "", email: "", phone: "", location: "", links: [] },
    summary: "",
    sections: (["experience", "projects", "education", "skills"] as SectionKind[]).map(emptySection),
  };
}

/** Accept anything stored or sent by a client and return a valid document. */
export function sanitizeDoc(raw: unknown): ResumeDoc {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<ResumeDoc>;
  const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
  const h = (d.header ?? {}) as Partial<ResumeDoc["header"]>;
  const kinds: SectionKind[] = ["experience", "projects", "education", "skills", "achievements", "custom"];
  const sections = Array.isArray(d.sections) ? d.sections.slice(0, 12) : [];
  return {
    version: 1,
    header: {
      name: str(h.name, 120),
      title: str(h.title, 160),
      email: str(h.email, 160),
      phone: str(h.phone, 40),
      location: str(h.location, 120),
      links: (Array.isArray(h.links) ? h.links : []).slice(0, 6).map((l) => ({ label: str(l?.label, 40), url: str(l?.url, 300) })),
    },
    summary: str(d.summary, 1500),
    sections: sections.map((s) => {
      const kind = kinds.includes(s?.kind as SectionKind) ? (s.kind as SectionKind) : "custom";
      return {
        id: str(s?.id, 40) || rid("s"),
        kind,
        title: str(s?.title, 60) || SECTION_TITLES[kind],
        items: (Array.isArray(s?.items) ? s.items : []).slice(0, 20).map((it) => ({
          id: str(it?.id, 40) || rid("i"),
          heading: str(it?.heading, 160),
          subheading: str(it?.subheading, 160),
          meta: str(it?.meta, 80),
          location: str(it?.location, 80),
          text: str(it?.text, 600),
          bullets: (Array.isArray(it?.bullets) ? it.bullets : []).slice(0, 12).map((b) => ({ id: str(b?.id, 40) || rid("b"), text: str(b?.text, 600) })),
        })),
      };
    }),
  };
}

/** All the words in the resume, for matching against a job. */
export function docText(doc: ResumeDoc): string {
  const parts = [doc.header.title, doc.summary];
  for (const s of doc.sections) for (const it of s.items) parts.push(it.heading, it.subheading, it.text, ...it.bullets.map((b) => b.text));
  return parts.filter(Boolean).join("\n");
}

/** Skills the resume shows anywhere (skills section, bullets, summary). */
export function docSkills(doc: ResumeDoc): string[] {
  const listed = doc.sections.filter((s) => s.kind === "skills").flatMap((s) => s.items.flatMap((it) => it.text.split(/[,;|]/)));
  return normalizeSkills([...listed.map((x) => x.trim()).filter(Boolean), ...findSkills(docText(doc))]);
}

/** Add skills to the skills section (to a "Other" group if there is no better place). */
export function addSkillsToDoc(doc: ResumeDoc, skills: string[]): ResumeDoc {
  if (skills.length === 0) return doc;
  const next = structuredClone(doc);
  let section = next.sections.find((s) => s.kind === "skills");
  if (!section) {
    section = { id: rid("s"), kind: "skills", title: SECTION_TITLES.skills, items: [] };
    next.sections.push(section);
  }
  const have = new Set(docSkills(next).map((s) => s.toLowerCase()));
  const toAdd = skills.filter((s) => !have.has(s.toLowerCase()));
  if (toAdd.length === 0) return next;
  const target = section.items.find((it) => /other|tools|technolog|framework/i.test(it.heading)) ?? section.items[section.items.length - 1];
  if (target) target.text = [target.text.trim(), ...toAdd].filter(Boolean).join(", ");
  else section.items.push({ ...emptyItem("skills"), heading: "Skills", text: toAdd.join(", ") });
  return next;
}

export function replaceBullet(doc: ResumeDoc, bulletId: string, text: string): ResumeDoc {
  const next = structuredClone(doc);
  for (const s of next.sections) for (const it of s.items) for (const b of it.bullets) if (b.id === bulletId) b.text = text;
  return next;
}

export function findBullet(doc: ResumeDoc, bulletId: string): { section: ResumeSection; item: ResumeItem; bullet: ResumeBullet } | null {
  for (const section of doc.sections) for (const item of section.items) for (const bullet of item.bullets) if (bullet.id === bulletId) return { section, item, bullet };
  return null;
}

// ---------------------------------------------------------------------------
// LaTeX export (open in Overleaf or any LaTeX editor)

export function latexEscape(s: string): string {
  return s
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([#$%&_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

/** URLs keep their characters except the two LaTeX treats specially inside \\href. */
function latexUrl(u: string): string {
  return u.replace(/([%#])/g, "\\$1");
}

export function toLatex(doc: ResumeDoc): string {
  const e = latexEscape;
  const h = doc.header;
  const contact = [h.phone, h.email && `\\href{mailto:${h.email}}{${e(h.email)}}`, h.location && e(h.location), ...h.links.map((l) => `\\href{${latexUrl(l.url)}}{${e(l.label || l.url)}}`)]
    .filter(Boolean)
    .join(" $|$ ");
  const out: string[] = [
    "\\documentclass[letterpaper,11pt]{article}",
    "\\usepackage[margin=0.6in]{geometry}",
    "\\usepackage[hidelinks]{hyperref}",
    "\\usepackage{enumitem}",
    "\\usepackage{titlesec}",
    "\\pagestyle{empty}",
    "\\setlength{\\parindent}{0pt}",
    "\\titleformat{\\section}{\\large\\scshape\\raggedright}{}{0em}{}[\\titlerule]",
    "\\titlespacing{\\section}{0pt}{10pt}{6pt}",
    "\\setlist[itemize]{leftmargin=0.15in, itemsep=1pt, topsep=2pt}",
    "",
    "\\begin{document}",
    "\\begin{center}",
    `  {\\Huge\\scshape ${e(h.name || "Your Name")}} \\\\ \\vspace{2pt}`,
    h.title ? `  ${e(h.title)} \\\\ \\vspace{2pt}` : "",
    `  \\small ${contact}`,
    "\\end{center}",
  ];
  if (doc.summary.trim()) out.push("", "\\section{Summary}", e(doc.summary.trim()));
  for (const s of doc.sections) {
    const items = s.items.filter((it) => it.heading || it.text || it.bullets.some((b) => b.text.trim()));
    if (items.length === 0) continue;
    out.push("", `\\section{${e(s.title)}}`);
    if (s.kind === "skills") {
      out.push("\\begin{itemize}[leftmargin=0in, label={}]");
      for (const it of items) out.push(`  \\item \\textbf{${e(it.heading)}}{: ${e(it.text)}}`);
      out.push("\\end{itemize}");
      continue;
    }
    for (const it of items) {
      out.push(`\\textbf{${e(it.heading)}} \\hfill ${e(it.meta)} \\\\`);
      if (it.subheading || it.location) out.push(`\\textit{${e(it.subheading)}} \\hfill \\textit{${e(it.location)}}`);
      const bullets = it.bullets.filter((b) => b.text.trim());
      if (bullets.length) {
        out.push("\\begin{itemize}");
        for (const b of bullets) out.push(`  \\item ${e(b.text.trim())}`);
        out.push("\\end{itemize}");
      }
      out.push("\\vspace{4pt}");
    }
  }
  out.push("", "\\end{document}", "");
  return out.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
}
