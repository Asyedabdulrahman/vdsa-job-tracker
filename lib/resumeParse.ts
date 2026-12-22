/**
 * Reading a resume's text into structured data.
 *
 * `parseResumeText` works without AI: it splits the text into sections by their headings and
 * picks out contact details, skills and experience with patterns. The AI reader (server only)
 * returns the same `ParsedResume` shape and is run first when an API key is configured; this one
 * is the fallback, so resumes can always be read.
 */
import { emptyDoc, rid, type ResumeDoc, type ResumeItem, type ResumeSection } from "./resumeDoc";
import { findSkills, normalizeSkills } from "./skills";

export interface ParsedExperience {
  title: string;
  company: string;
  location: string;
  dates: string;
  bullets: string[];
}

export interface ParsedProject {
  name: string;
  tech: string;
  bullets: string[];
}

export interface ParsedEducation {
  school: string;
  degree: string;
  dates: string;
  score: string;
}

export interface ParsedResume {
  name: string;
  email: string;
  phone: string;
  location: string;
  headline: string;
  summary: string;
  yearsExperience: number;
  skills: string[];
  /** Skill groups as written in the resume ("Languages: Java, Python"). */
  skillGroups: { name: string; skills: string[] }[];
  experience: ParsedExperience[];
  projects: ParsedProject[];
  education: ParsedEducation[];
  achievements: string[];
  links: { linkedin: string; github: string; portfolio: string };
}

export function emptyParsed(): ParsedResume {
  return {
    name: "",
    email: "",
    phone: "",
    location: "",
    headline: "",
    summary: "",
    yearsExperience: 0,
    skills: [],
    skillGroups: [],
    experience: [],
    projects: [],
    education: [],
    achievements: [],
    links: { linkedin: "", github: "", portfolio: "" },
  };
}

type SectionName = "summary" | "experience" | "projects" | "education" | "skills" | "achievements" | "other";

const HEADINGS: [SectionName, RegExp][] = [
  ["summary", /^(professional\s+)?(summary|profile|objective|about( me)?|career objective)$/i],
  ["experience", /^(work\s+|professional\s+)?(experience|employment( history)?|work history|internships?)$/i],
  ["projects", /^(academic\s+|personal\s+|key\s+)?projects?$/i],
  ["education", /^(education|academics?|academic (background|qualifications?)|qualifications?)$/i],
  ["skills", /^(technical\s+|key\s+|core\s+)?(skills|technologies|tech stack|competencies|skills? (&|and) tools)$/i],
  ["achievements", /^(achievements?|awards?|honou?rs|certifications?( (&|and) achievements?)?|accomplishments|extra[- ]?curricular|positions of responsibility)$/i],
];

const BULLET = /^\s*(?:[•●▪◦‣∙·*–-]|\d+[.)])\s+/;

/**
 * PDFs often lose bullet symbols (they're drawn, not text), so a bullet can arrive as a plain line.
 * A line reads as a bullet when it's a sentence: an action verb first, a full stop at the end, or long.
 */
const ACTION_VERB = /^(built|led|developed|designed|implemented|created|moved|deployed|reduced|improved|worked|wrote|managed|migrated|optimi[sz]ed|automated|owned|added|launched|shipped|integrated|mentored|increased|cut|delivered|refactored|set up|wrote|maintained|collaborated|contributed|achieved|won|solved|handled|analy[sz]ed|trained|tested|used|scaled|drove|introduced|architected|enabled|resolved|configured|engineered)\b/i;
function looksLikeBullet(line: string): boolean {
  if (DATE_RANGE.test(line)) return false;
  return ACTION_VERB.test(line) || /[.!]$/.test(line) || line.length > 80;
}
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const DATE = `(?:${MONTH}\\s*'?\\d{2,4}|\\d{1,2}/\\d{2,4}|\\d{4})`;
const DATE_RANGE = new RegExp(`(${DATE})\\s*(?:-|–|—|to)\\s*(${DATE}|present|current|now|till date|ongoing)`, "i");

function headingOf(line: string): SectionName | null {
  const clean = line.replace(/[:|]+$/, "").trim();
  if (clean.length > 40) return null;
  for (const [name, re] of HEADINGS) if (re.test(clean)) return name;
  return null;
}

function splitSections(lines: string[]): { head: string[]; sections: Map<SectionName, string[]> } {
  const sections = new Map<SectionName, string[]>();
  const head: string[] = [];
  let current: SectionName | null = null;
  for (const line of lines) {
    const h = headingOf(line);
    if (h) {
      current = h;
      if (!sections.has(h)) sections.set(h, []);
      continue;
    }
    if (current) sections.get(current)!.push(line);
    else head.push(line);
  }
  return { head, sections };
}

function toDate(s: string, now: Date): Date | null {
  const t = s.trim().toLowerCase();
  if (/present|current|now|till|ongoing/.test(t)) return now;
  const m = t.match(new RegExp(`^(${MONTH})\\s*'?(\\d{2,4})$`));
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  if (m) {
    const month = months.findIndex((x) => m[1].startsWith(x));
    let year = Number(m[2]);
    if (year < 100) year += 2000;
    return new Date(year, Math.max(0, month), 1);
  }
  const slash = t.match(/^(\d{1,2})\/(\d{2,4})$/);
  if (slash) {
    let year = Number(slash[2]);
    if (year < 100) year += 2000;
    return new Date(year, Number(slash[1]) - 1, 1);
  }
  const year = t.match(/^(\d{4})$/);
  if (year) return new Date(Number(year[1]), 0, 1);
  return null;
}

/** Years of work from the experience dates (internships count half). */
export function yearsFromRanges(entries: { dates: string; title: string }[], now = new Date()): number {
  let months = 0;
  for (const e of entries) {
    const m = e.dates.match(DATE_RANGE);
    if (!m) continue;
    const a = toDate(m[1], now);
    const b = toDate(m[2], now);
    if (!a || !b || b < a) continue;
    const span = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1;
    months += /intern/i.test(e.title) ? span / 2 : span;
  }
  return Math.round((months / 12) * 10) / 10;
}

function isContinuation(prevBullet: string | undefined, line: string): boolean {
  if (!prevBullet) return false;
  if (DATE_RANGE.test(line) || BULLET.test(line)) return false;
  // Previous line didn't end a sentence (e.g. ended with comma, word, hyphen)
  if (!/[.!?]$/.test(prevBullet.trim())) return true;
  // Line starts lowercase or with punctuation/unit fragment
  if (/^[a-z0-9(]/.test(line)) return true;
  return false;
}

function parseExperience(lines: string[]): ParsedExperience[] {
  const out: ParsedExperience[] = [];
  let cur: ParsedExperience | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (BULLET.test(line)) {
      if (!cur) cur = { title: "", company: "", location: "", dates: "", bullets: [] };
      cur.bullets.push(line.replace(BULLET, "").trim());
      continue;
    }
    const prevBullet = cur?.bullets[cur.bullets.length - 1];
    if (cur && isContinuation(prevBullet, line)) {
      cur.bullets[cur.bullets.length - 1] = `${prevBullet} ${line}`;
      continue;
    }
    if (cur && cur.title && (cur.company || cur.dates) && looksLikeBullet(line)) {
      cur.bullets.push(line);
      continue;
    }
    const range = line.match(DATE_RANGE);
    if (cur && cur.bullets.length > 0 && !range && line.length > 60) {
      // A wrapped bullet line.
      cur.bullets[cur.bullets.length - 1] += ` ${line}`;
      continue;
    }
    if (!cur || cur.bullets.length > 0 || (cur.title && cur.company && range && cur.dates)) {
      if (cur) out.push(cur);
      cur = { title: "", company: "", location: "", dates: "", bullets: [] };
    }
    const withoutDates = range ? line.replace(range[0], "").replace(/[|,–-]\s*$/, "").trim() : line;
    if (range && !cur.dates) cur.dates = range[0];
    const parts = withoutDates.split(/\s+(?:\||—|–|-|at|@)\s+|,\s+/).map((p) => p.trim()).filter(Boolean);
    if (!cur.title) {
      cur.title = parts[0] ?? "";
      if (parts[1]) cur.company = parts[1];
      if (parts[2]) cur.location = parts[2];
    } else if (!cur.company) {
      cur.company = parts[0] ?? "";
      if (parts[1]) cur.location = parts[1];
    } else if (!cur.location && withoutDates) {
      cur.location = withoutDates;
    }
  }
  if (cur && (cur.title || cur.bullets.length)) out.push(cur);
  return out.slice(0, 10);
}

function parseProjects(lines: string[]): ParsedProject[] {
  const out: ParsedProject[] = [];
  let cur: ParsedProject | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (BULLET.test(line) && cur) {
      cur.bullets.push(line.replace(BULLET, "").trim());
      continue;
    }
    const prevBullet = cur?.bullets[cur.bullets.length - 1];
    if (cur && isContinuation(prevBullet, line) && !line.includes("|")) {
      cur.bullets[cur.bullets.length - 1] = `${prevBullet} ${line}`;
      continue;
    }
    if (cur && looksLikeBullet(line) && !line.includes("|")) {
      cur.bullets.push(line);
      continue;
    }
    if (cur && cur.bullets.length > 0 && line.length > 60 && !line.includes("|")) {
      cur.bullets[cur.bullets.length - 1] += ` ${line}`;
      continue;
    }
    if (cur) out.push(cur);
    const [name, ...rest] = line.replace(BULLET, "").split(/\s*[|–—:]\s*/);
    cur = { name: name.trim(), tech: rest.join(", ").replace(DATE_RANGE, "").trim(), bullets: [] };
  }
  if (cur) out.push(cur);
  return out.slice(0, 8);
}

function parseEducation(lines: string[]): ParsedEducation[] {
  const out: ParsedEducation[] = [];
  let cur: ParsedEducation | null = null;
  for (const raw of lines) {
    const line = raw.replace(BULLET, "").trim();
    if (!line) continue;
    const isSchool = /(university|college|institute|school|iit|nit|iiit|academy|vidyalaya)/i.test(line);
    const range = line.match(DATE_RANGE) ?? line.match(/\b(19|20)\d{2}\b/);
    const score = line.match(/\b(cgpa|gpa|percentage|%)\b.*|\b\d{1,2}(\.\d+)?\s*%|\b\d\.\d{1,2}\s*\/\s*10\b/i);
    if (isSchool || !cur) {
      if (cur) out.push(cur);
      cur = { school: "", degree: "", dates: "", score: "" };
    }
    const text = line.replace(range?.[0] ?? "", "").trim();
    if (isSchool && !cur.school) {
      const [school, degree] = text.split(/\s*[|,—–]\s*/);
      cur.school = school;
      if (degree && !cur.degree && !/\b(cgpa|gpa)\b|%/i.test(degree)) cur.degree = degree;
    } else if (!cur.degree) cur.degree = text;
    if (range && !cur.dates) cur.dates = range[0];
    if (score && !cur.score) cur.score = score[0].trim();
  }
  if (cur) out.push(cur);
  return out.filter((e) => e.school || e.degree).slice(0, 5);
}

function parseSkillGroups(lines: string[]): { name: string; skills: string[] }[] {
  const groups: { name: string; skills: string[] }[] = [];
  for (const raw of lines) {
    const line = raw.replace(BULLET, "").trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z &/]{2,40}):\s*(.+)$/);
    const name = m ? m[1].trim() : "Skills";
    const items = (m ? m[2] : line).split(/\s*[,;|•]\s*/).map((s) => s.trim()).filter((s) => s && s.length < 40);
    if (items.length) groups.push({ name, skills: items });
  }
  return groups.slice(0, 8);
}

/** Read a resume's plain text (from the PDF) into structured data. */
export function parseResumeText(text: string, now = new Date()): ParsedResume {
  const r = emptyParsed();
  const clean = text.replace(/\r/g, "").replace(/[ \t]/g, " ");
  const lines = clean.split("\n").map((l) => l.replace(/\s{2,}/g, " ").trim()).filter((l) => l.length > 0);
  if (lines.length === 0) return r;

  r.email = clean.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] ?? "";
  r.phone = clean.match(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b|\+\d{1,3}[\s-]?\d{3,4}[\s-]?\d{3,4}[\s-]?\d{3,4}/)?.[0]?.trim() ?? "";
  const url = (re: RegExp) => {
    const m = clean.match(re)?.[0] ?? "";
    return m && !/^https?:/.test(m) ? `https://${m}` : m;
  };
  r.links.linkedin = url(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w-]+\/?/i);
  r.links.github = url(/(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+\/?/i);

  const { head, sections } = splitSections(lines);
  // The name is usually the first short line without contact details.
  r.name =
    head.find((l) => l.length <= 40 && /^[A-Za-z][A-Za-z .'-]+$/.test(l) && l.split(" ").length <= 5 && !/resume|curriculum/i.test(l)) ?? "";
  r.headline = head.find((l) => l !== r.name && l.length <= 80 && !/@|\d{5}|linkedin|github|http/i.test(l)) ?? "";
  r.location = head.join(" ").match(/\b(Bengaluru|Bangalore|Chennai|Hyderabad|Pune|Mumbai|Delhi|Noida|Gurugram|Gurgaon|Kolkata|Coimbatore|Kochi|Madurai)\b/i)?.[0] ?? "";

  r.summary = (sections.get("summary") ?? []).join(" ").slice(0, 800);
  r.experience = parseExperience(sections.get("experience") ?? []);
  r.projects = parseProjects(sections.get("projects") ?? []);
  r.education = parseEducation(sections.get("education") ?? []);
  r.skillGroups = parseSkillGroups(sections.get("skills") ?? []);
  r.achievements = (sections.get("achievements") ?? []).map((l) => l.replace(BULLET, "").trim()).filter(Boolean).slice(0, 8);
  r.yearsExperience = yearsFromRanges(r.experience, now);
  r.skills = normalizeSkills([...r.skillGroups.flatMap((g) => g.skills), ...findSkills(clean)]).slice(0, 40);
  if (!r.headline && r.experience[0]?.title) r.headline = r.experience[0].title;
  return r;
}

/** Make AI output safe and consistent (types, lengths, canonical skill names). */
export function tidyParsed(raw: unknown, fallback: ParsedResume): ParsedResume {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const arr = <T,>(v: unknown, map: (x: Record<string, unknown>) => T, max: number): T[] =>
    Array.isArray(v) ? v.slice(0, max).map((x) => map((x && typeof x === "object" ? x : {}) as Record<string, unknown>)) : [];
  const strs = (v: unknown, max: number) => (Array.isArray(v) ? v.map((x) => str(x, 400)).filter(Boolean).slice(0, max) : []);
  const links = (o.links && typeof o.links === "object" ? o.links : {}) as Record<string, unknown>;
  const years = typeof o.yearsExperience === "number" && o.yearsExperience >= 0 && o.yearsExperience < 50 ? o.yearsExperience : fallback.yearsExperience;
  const groups = arr(o.skillGroups, (g) => ({ name: str(g.name, 40) || "Skills", skills: strs(g.skills, 30) }), 8);
  return {
    name: str(o.name, 120) || fallback.name,
    email: str(o.email, 160) || fallback.email,
    phone: str(o.phone, 40) || fallback.phone,
    location: str(o.location, 120) || fallback.location,
    headline: str(o.headline, 160) || fallback.headline,
    summary: str(o.summary, 1200),
    yearsExperience: Math.round(years * 10) / 10,
    skills: normalizeSkills([...strs(o.skills, 60), ...groups.flatMap((g) => g.skills)]).slice(0, 50),
    skillGroups: groups,
    experience: arr(o.experience, (e) => ({ title: str(e.title, 120), company: str(e.company, 120), location: str(e.location, 80), dates: str(e.dates, 60), bullets: strs(e.bullets, 10) }), 10),
    projects: arr(o.projects, (p) => ({ name: str(p.name, 120), tech: str(p.tech, 200), bullets: strs(p.bullets, 8) }), 8),
    education: arr(o.education, (e) => ({ school: str(e.school, 160), degree: str(e.degree, 160), dates: str(e.dates, 60), score: str(e.score, 40) }), 5),
    achievements: strs(o.achievements, 10),
    links: { linkedin: str(links.linkedin, 200) || fallback.links.linkedin, github: str(links.github, 200) || fallback.links.github, portfolio: str(links.portfolio, 200) },
  };
}

/** Start a builder document from a parsed resume. */
export function docFromParsed(p: ParsedResume): ResumeDoc {
  const doc = emptyDoc();
  doc.header = {
    name: p.name,
    title: p.headline,
    email: p.email,
    phone: p.phone,
    location: p.location,
    links: [
      p.links.linkedin && { label: "LinkedIn", url: p.links.linkedin },
      p.links.github && { label: "GitHub", url: p.links.github },
      p.links.portfolio && { label: "Portfolio", url: p.links.portfolio },
    ].filter((l): l is { label: string; url: string } => !!l),
  };
  doc.summary = p.summary;
  const bullets = (list: string[]) => (list.length ? list : [""]).map((text) => ({ id: rid("b"), text }));
  const item = (x: Partial<ResumeItem>): ResumeItem => ({ id: rid("i"), heading: "", subheading: "", meta: "", location: "", bullets: [], text: "", ...x });
  const section = (kind: ResumeSection["kind"], title: string, items: ResumeItem[]): ResumeSection => ({ id: rid("s"), kind, title, items });
  doc.sections = [
    section("experience", "Experience", p.experience.map((e) => item({ heading: e.title, subheading: e.company, meta: e.dates, location: e.location, bullets: bullets(e.bullets) }))),
    section("projects", "Projects", p.projects.map((x) => item({ heading: x.name, subheading: x.tech, bullets: bullets(x.bullets) }))),
    section("education", "Education", p.education.map((e) => item({ heading: e.school, subheading: [e.degree, e.score].filter(Boolean).join(" · "), meta: e.dates }))),
    section(
      "skills",
      "Technical Skills",
      (p.skillGroups.length ? p.skillGroups : [{ name: "Skills", skills: p.skills }]).map((g) => item({ heading: g.name, text: g.skills.join(", ") })),
    ),
  ];
  if (p.achievements.length) doc.sections.push(section("achievements", "Achievements", [item({ heading: "", bullets: bullets(p.achievements) })]));
  for (const s of doc.sections) if (s.items.length === 0) s.items.push(item(s.kind === "skills" ? {} : { bullets: bullets([]) }));
  return doc;
}
