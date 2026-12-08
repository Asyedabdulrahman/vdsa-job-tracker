/**
 * Turns pasted job posts into structured jobs.
 *
 * Handles, in any mix and any number at once:
 * - WhatsApp key/value posts ("Company : Qualcomm"), case-insensitive, with aliases
 *   (Role/Position/Title, Exp/Experience, Salary/CTC/Package, Link/Apply/URL, ...)
 * - *bold* / _italic_ / ~strike~ markup, emojis, bullets and numbered lists
 * - values on the line after their label ("Company:\nQualcomm")
 * - emoji-labelled lines ("📍 Bengaluru", "🔗 https://...")
 * - multi-line sections (Job Description / Requirements / Skills ...) collected into `jd`
 * - one post listing several roles as bullets → one job per role
 * - free text: "Qualcomm is hiring XR Engineers in Bengaluru", "Hiring: SDE II at Google",
 *   "Amazon | SDE 2 | Hyderabad", "Data Analyst at Swiggy, Bengaluru"
 * - bare lists of links (company guessed from the careers domain)
 * - WhatsApp chat exports ("[08/12/26, 10:30 AM] Ravi: ...")
 *
 * Posts are split on each new "Company" line, on separator lines (---, ===), on chat-export
 * message headers, and on blank lines between free-text posts.
 */

export type ParsedField =
  | "company"
  | "role"
  | "location"
  | "experience_required"
  | "salary_range"
  | "apply_link"
  | "jd";

export interface ParsedJob {
  company: string;
  role: string;
  location: string;
  experience_required: string;
  salary_range: string;
  apply_link: string;
  jd: string;
  warnings: string[];
}

// ---------------------------------------------------------------------------
// Vocabulary

const ALIASES: Record<ParsedField, string[]> = {
  company: [
    "company", "company name", "companyname", "organisation", "organization", "org", "employer",
    "firm", "hiring company", "client", "brand",
  ],
  role: [
    "role", "roles", "position", "positions", "title", "job title", "job role", "job roles",
    "designation", "opening", "openings", "open position", "open positions", "open roles", "job",
    "profile", "job profile", "post", "vacancy", "vacancies", "hiring for",
  ],
  location: [
    "location", "locations", "job location", "work location", "loc", "place", "city", "office",
    "based in", "base location", "work mode", "mode", "job type",
  ],
  experience_required: [
    "exp", "experience", "experience required", "exp required", "required experience",
    "years of experience", "yoe", "work experience", "experience level", "min experience",
    "minimum experience", "level", "levels", "batch", "eligible batch", "eligibility batch",
  ],
  salary_range: [
    "salary", "salary range", "ctc", "ctc range", "package", "compensation", "pay", "stipend",
    "lpa", "budget", "offered ctc", "pay range",
  ],
  apply_link: [
    "link", "links", "apply", "url", "apply link", "apply here", "application link", "job link",
    "careers link", "career link", "apply at", "apply now", "link to apply", "registration link",
    "apply using", "apply via", "job url", "application", "jd link", "website",
  ],
  jd: [
    "jd", "job description", "description", "about the role", "about role", "role description",
    "responsibilities", "key responsibilities", "roles and responsibilities", "requirements",
    "requirement", "skills", "skills required", "required skills", "key skills", "must have",
    "good to have", "nice to have", "qualifications", "qualification", "eligibility", "tech stack",
    "about", "about company", "about us", "perks", "benefits", "what you will do", "who you are",
    "details", "job details", "notes", "note",
  ],
};

const ALIAS_LOOKUP = new Map<string, ParsedField>();
for (const [field, names] of Object.entries(ALIASES) as [ParsedField, string[]][]) {
  for (const n of names) ALIAS_LOOKUP.set(n, field);
}

/** Labels that mean "everything that follows belongs to the JD" — kept as a heading. */
const JD_HEADINGS_KEPT = new Set(ALIASES.jd.filter((a) => !["jd", "job description", "description"].includes(a)));

const EMOJI_FIELDS: [RegExp, ParsedField][] = [
  [/^(?:🏢|🏬|🏭|🏛|🏦)/u, "company"],
  [/^(?:💼|👨‍💻|👩‍💻|🧑‍💻|🧑‍🔬|🎯|👔)/u, "role"],
  [/^(?:📍|🌍|🌏|🌎|🗺|🏠)/u, "location"],
  [/^(?:💰|💵|💸|🤑|💲)/u, "salary_range"],
  [/^(?:🔗|👉|🖇|📎|✅\s*apply)/iu, "apply_link"],
  [/^(?:⏳|🎓|🧑‍🎓|📆|🗓)/u, "experience_required"],
  [/^(?:📝|📄|📋|📌)/u, "jd"],
];

const CITY_RE =
  /\b(Bengaluru|Bangalore|Hyderabad|Chennai|Pune|Mumbai|Navi Mumbai|New Delhi|Delhi(?: NCR)?|NCR|Gurugram|Gurgaon|Noida|Greater Noida|Kolkata|Ahmedabad|Kochi|Cochin|Trivandrum|Thiruvananthapuram|Coimbatore|Mysuru|Mysore|Jaipur|Chandigarh|Mohali|Indore|Bhubaneswar|Nagpur|Vizag|Visakhapatnam|Vadodara|Lucknow|Mangalore|Mangaluru|Madurai|Remote|Hybrid|Work from home|WFH|Pan India|Anywhere in India|Singapore|Dubai|London|Berlin|Amsterdam|Toronto|San Francisco|Seattle|New York)\b/gi;

const ROLE_WORD_RE =
  /\b(engineer|engineers|developer|developers|dev|analyst|scientist|intern|internship|manager|designer|sde|sdet|swe|lead|architect|consultant|associate|specialist|tester|qa|devops|sre|admin|administrator|executive|trainee|programmer|researcher|head|director|officer|recruiter|product|marketing|sales|support|technician|fresher|freshers|graduate|apprentice|mle|ml|ai|data|backend|frontend|full ?stack|android|ios|cloud|security)\b/i;

const HIRING_RE = /\b(?:is|are|now|we're|we are|urgently)?\s*hiring\b|\bjob alert\b|\bopenings?\b|\bvacanc(?:y|ies)\b|\blooking for\b/i;

const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+|\bwww\.[^\s<>"'`]+/gi;
const HAS_URL_RE = new RegExp(URL_RE.source, "i");

const CHAT_HEADER_RE =
  /^\s*\[?\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?[^:\n]{1,40}?:\s/i;

const SEPARATOR_RE = /^\s*([-=_*~—–•·.#])\1{2,}\s*$|^\s*(?:[-=*~]\s*){3,}$/;

const BULLET_RE =
  /^(?:[•●○◦▪▫■□►▶➤➢➔→⇒»·✓✔☑️]\s*|[-*+>–—]+\s+|\(?\d{1,2}[.)]\s+|[a-z]\)\s+)/iu;

// Not job sites: never use these to guess a company name.
const GENERIC_HOSTS =
  /(?:^|\.)(?:linkedin|lnkd|naukri|indeed|instahyre|wellfound|angel|cutshort|iimjobs|hirist|foundit|monster|glassdoor|unstop|internshala|google|forms|gle|bit|tinyurl|t|wa|whatsapp|telegram|youtube|youtu|medium|notion|github|twitter|x|facebook|instagram|shine|apna|timesjobs|freshersworld|ziprecruiter|simplyhired|rebrand|shorturl|cutt|rb|tiny)\.[a-z.]+$/i;

const ATS_PATH_HOSTS =
  /^(?:boards\.greenhouse\.io|job-boards\.greenhouse\.io|boards\.eu\.greenhouse\.io|jobs\.lever\.co|jobs\.eu\.lever\.co|jobs\.ashbyhq\.com|apply\.workable\.com|jobs\.smartrecruiters\.com|careers\.smartrecruiters\.com|jobs\.jobvite\.com|ats\.rippling\.com|jobs\.gem\.com|app\.dover\.com)$/i;

const ATS_SUBDOMAIN_HOSTS =
  /^([a-z0-9-]+)\.(?:wd\d+\.myworkdayjobs\.com|myworkdayjobs\.com|recruitee\.com|breezy\.hr|zohorecruit\.(?:com|in)|bamboohr\.com|freshteam\.com|keka\.com|darwinbox\.in|teamtailor\.com|workable\.com|jobs\.personio\.de|kekahire\.com)$/i;

// ---------------------------------------------------------------------------
// Line cleaning

const EMOJI_RE =
  /[0-9#*]\uFE0F?\u20E3|[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu;

function trimUrl(url: string): string {
  let u = url.replace(/[*_~]+$/, "").replace(/[.,;:!?'"»]+$/, "");
  if (u.endsWith(")") && !u.includes("(")) u = u.slice(0, -1);
  return u.replace(/[*_~]+$/, "");
}

function normalizeUrl(url: string): string {
  const u = trimUrl(url);
  return /^www\./i.test(u) ? `https://${u}` : u;
}

/** Strip WhatsApp markup and emojis from the text around URLs, leaving URLs untouched. */
function stripMarkup(text: string): string {
  const parts: string[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const url = trimUrl(m[0]);
    parts.push(cleanText(text.slice(last, m.index)), url);
    last = m.index + url.length;
  }
  parts.push(cleanText(text.slice(last)));
  return parts.join("");
}

function cleanText(s: string): string {
  return s
    .replace(EMOJI_RE, "")
    .replace(/```/g, "")
    .replace(/[*~`]/g, "")
    .replace(/(^|[\s(:[\-])_+(?=\S)/g, "$1")
    .replace(/(\S)_+(?=[\s):,.!\]-]|$)/g, "$1");
}

interface Line {
  raw: string;
  text: string;
  bulleted: boolean;
  blank: boolean;
}

function prepareLine(raw: string): Line {
  const base = raw.replace(/[\u00a0\u2007\u202f]/g, " ").replace(/\t/g, " ");
  let text = stripMarkup(base).trim();
  const bulletMatch = BULLET_RE.exec(text);
  const bulleted = !!bulletMatch || /^\s*[-*•●▪➤→]\s*\S/.test(base.trim()) || /^\s*[0-9]\uFE0F?\u20E3/.test(base);
  if (bulletMatch) text = text.slice(bulletMatch[0].length);
  text = text.replace(/\s{2,}/g, " ").trim();
  return { raw: base, text, bulleted, blank: text.length === 0 };
}

// ---------------------------------------------------------------------------
// Key detection

function normalizeKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/\(s\)/g, "s")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const KEY_RE = /^([A-Za-z][A-Za-z .'/&()]{0,40}?)\s*(?::|：|=|\s[-–—]\s|[-–—]{1,2}>|=>|→|\|)\s*(.*)$/;

interface KeyHit {
  field: ParsedField;
  label: string;
  value: string;
}

function detectKey(line: Line): KeyHit | null {
  const text = line.text;
  if (!text || /^(?:https?:\/\/|www\.)/i.test(text)) return null;

  const m = KEY_RE.exec(text);
  if (m) {
    const label = normalizeKey(m[1]);
    const field = ALIAS_LOOKUP.get(label);
    if (field) return { field, label, value: m[2].trim() };
  }
  // A label on its own line ("Job Description", "Company") — value follows on the next lines.
  if (!/^[A-Za-z][A-Za-z .'/&()]*[:：\-–—]?\s*$/.test(text)) return null;
  const alone = normalizeKey(text.replace(/[:：\-–—]+\s*$/, ""));
  if (alone.split(" ").length <= 4) {
    const field = ALIAS_LOOKUP.get(alone);
    if (field && (field !== "role" || /[:：]\s*$/.test(text) || alone !== "job")) {
      return { field, label: alone, value: "" };
    }
  }
  return null;
}

function detectEmojiField(line: Line): ParsedField | null {
  const t = line.raw.trim().replace(/^[*_~\s]+/, "");
  for (const [re, field] of EMOJI_FIELDS) if (re.test(t)) return field;
  return null;
}

// ---------------------------------------------------------------------------
// Blocks (one block ≈ one post)

const SINGLE_FIELDS: ParsedField[] = ["company", "location", "experience_required", "salary_range", "apply_link"];

class Block {
  fields: Partial<Record<ParsedField, string>> = {};
  roles: string[] = [];
  jd: string[] = [];
  loose: Line[] = [];
  lines: Line[] = [];
  firstKey: ParsedField | null = null;
  hasKeys = false;
  pending: { field: ParsedField; label: string } | null = null;

  get empty() {
    return this.lines.every((l) => l.blank);
  }

  set(field: ParsedField, value: string) {
    if (!value) return;
    if (field === "apply_link") {
      const url = firstUrl(value);
      value = url ?? value;
    }
    if (field === "role") {
      if (!this.roles.includes(value)) this.roles.push(value);
      this.fields.role ??= value;
      return;
    }
    if (field === "jd") {
      this.jd.push(value);
      return;
    }
    if (!this.fields[field]) this.fields[field] = value;
    else if (field === "location" && !this.fields.location!.toLowerCase().includes(value.toLowerCase())) {
      this.fields.location = `${this.fields.location} · ${value}`; // e.g. Location + Work mode
    }
  }
}

function startsFreeTextPost(text: string): boolean {
  return HIRING_RE.test(text) || !!extractFreeText(text.replace(URL_RE, "").trim());
}

function blockHasJob(block: Block): boolean {
  return block.lines.some((l) => HAS_URL_RE.test(l.text) || startsFreeTextPost(l.text));
}

function firstUrl(text: string): string | null {
  const m = text.match(URL_RE);
  return m ? normalizeUrl(m[0]) : null;
}

function segment(input: string): Block[] {
  const blocks: Block[] = [];
  let block = new Block();
  let prevBlank = true;

  const startNew = () => {
    if (!block.empty) blocks.push(block);
    block = new Block();
  };

  for (const rawLine of input.replace(/\r\n?/g, "\n").split("\n")) {
    let raw = rawLine;
    const header = CHAT_HEADER_RE.exec(raw);
    if (header) {
      startNew();
      raw = raw.slice(header[0].length);
    }
    if (SEPARATOR_RE.test(raw)) {
      startNew();
      prevBlank = true;
      continue;
    }

    const line = prepareLine(raw);
    if (line.blank) {
      if (!block.empty) block.lines.push(line);
      block.pending = block.pending && (block.pending.field === "jd" || block.pending.field === "role") ? block.pending : null;
      prevBlank = true;
      continue;
    }

    const key = detectKey(line);

    if (key) {
      const repeatsLead =
        (key.field === "company" && !!block.fields.company) ||
        (key.field === block.firstKey && key.field !== "jd" && !!block.fields[key.field] && !!key.value);
      // Free-text post followed by a key/value post.
      const freeTextBefore = !block.hasKeys && !block.empty && prevBlank;
      if (repeatsLead || freeTextBefore) startNew();

      block.hasKeys = true;
      block.firstKey ??= key.field;
      block.lines.push(line);
      if (key.field === "jd" && JD_HEADINGS_KEPT.has(key.label)) {
        const heading = key.label.replace(/\b\w/g, (c) => c.toUpperCase());
        block.jd.push(key.value ? `${heading}: ${key.value}` : `${heading}:`);
      } else {
        block.set(key.field, key.value);
      }
      block.pending = { field: key.field, label: key.label };
      prevBlank = false;
      continue;
    }

    // A paragraph of bare links after a post that already has its link: those are new jobs.
    if (prevBlank && !block.empty && isOnlyUrl(line.text) && (block.fields.apply_link || block.lines.some((l) => HAS_URL_RE.test(l.text))) && !block.pending) {
      startNew();
    }

    // Free-text posts separated by a blank line.
    if (!block.hasKeys && prevBlank && !block.empty && startsFreeTextPost(line.text) && blockHasJob(block)) {
      startNew();
    }

    // A new free-text post after a finished key/value post.
    if (block.hasKeys && prevBlank && block.fields.apply_link && HIRING_RE.test(line.text) && !block.pending?.field.match(/jd/)) {
      startNew();
    }

    block.lines.push(line);
    prevBlank = false;

    const pending = block.pending;
    if (pending) {
      const { field } = pending;
      if (field === "jd") {
        block.jd.push(line.bulleted ? `• ${line.text}` : line.text);
        continue;
      }
      if (field === "role") {
        if (!block.fields.role) {
          block.set("role", line.text);
          continue;
        }
        if (line.bulleted && !firstUrl(line.text)) {
          block.set("role", line.text);
          continue;
        }
        block.pending = null;
      } else if (SINGLE_FIELDS.includes(field)) {
        if (!block.fields[field] && (field === "apply_link" || !isOnlyUrl(line.text))) {
          block.set(field, line.text);
          continue;
        }
        block.pending = null;
      }
    }

    const emojiField = detectEmojiField(line);
    if (emojiField && !(emojiField in block.fields && emojiField !== "jd")) {
      if (emojiField === "apply_link" && !firstUrl(line.text)) {
        block.loose.push(line);
        continue;
      }
      block.set(emojiField, line.text);
      continue;
    }

    block.loose.push(line);
  }
  startNew();
  return blocks;
}

// ---------------------------------------------------------------------------
// Free-text extraction

function tidy(s: string | undefined): string {
  return (s ?? "")
    .replace(/#(\w)/g, "$1")
    .replace(/^[\s:\-–—|,!.]+|[\s:\-–—|,!.]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function looksLikeCompany(s: string): boolean {
  const t = s.trim();
  return t.length > 0 && t.length <= 50 && t.split(/\s+/).length <= 6 && !/^(we|we're|our|they|i|my|hi|hello|dear|urgent)\b/i.test(t);
}

interface FreeTextHit {
  company?: string;
  role?: string;
  location?: string;
}

function extractFreeText(text: string): FreeTextHit | null {
  // Only the headline sentence: stop at "!", "?", ". " or a call to action.
  const t = text
    .replace(/#(\w)/g, "$1")
    .split(/(?<=[!?])\s|\.\s|\s+(?:apply|link|dm|interested|send|share|refer|check)\b/i)[0]
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!t || t.length > 200) return null;

  // "Qualcomm is hiring XR Software Engineers in Bengaluru"
  let m = /^(?:we(?:'re| are) hiring[\s:!\-–]*)?(.+?)\s+(?:is|are)\s+(?:now\s+|urgently\s+|actively\s+)?hiring\b(?:\s+for)?(?:\s+(?:an?|the))?(?:\s*[:\-–]\s*|\s+)?(.*?)(?:\s+(?:in|at|for|@|from|-|–)\s+((?:[A-Z][\w.]*|remote|hybrid)(?:[ ,/&]+(?:[A-Z][\w.]*|remote|hybrid))*))?[\s.!]*$/i.exec(t);
  if (m && looksLikeCompany(m[1])) {
    return { company: tidy(m[1]), role: tidy(m[2]), location: tidy(m[3]) };
  }

  // "Hiring: SDE II at Google, Bengaluru" / "Hiring alert - Data Analyst @ Swiggy (Remote)"
  m = /^(?:urgent(?:ly)?\s+)?hiring(?:\s+alert)?(?:\s+for)?\s*[:\-–|!]*\s*(.+?)\s+(?:at|@|in)\s+([^,(|\-–]+?)(?:\s*[,(|\-–]\s*([^)]+)\)?)?[\s.!]*$/i.exec(t);
  if (m) return { role: tidy(m[1]), company: tidy(m[2]), location: tidy(m[3]) };

  // "Amazon | SDE 2 | Hyderabad"
  const parts = t.split(/\s+[|•·–—]\s+|\s+-\s+/).map((p) => tidy(p)).filter(Boolean);
  if (parts.length >= 2 && parts.length <= 4 && parts.every((p) => p.length <= 60)) {
    const roleIdx = parts.findIndex((p) => ROLE_WORD_RE.test(p));
    const locIdx = parts.findIndex((p, i) => i !== roleIdx && new RegExp(CITY_RE.source, "i").test(p));
    const companyIdx = parts.findIndex((p, i) => i !== roleIdx && i !== locIdx && looksLikeCompany(p));
    if (roleIdx >= 0 && companyIdx >= 0) {
      return { company: parts[companyIdx], role: parts[roleIdx], location: locIdx >= 0 ? parts[locIdx] : "" };
    }
  }

  // "Data Analyst at Swiggy, Bengaluru"
  m = /^(.+?)\s+(?:at|@)\s+([A-Z][\w&.'\- ]{0,40}?)(?:\s*[,(|\-–]\s*([^)]+)\)?)?[\s.!]*$/.exec(t);
  if (m && ROLE_WORD_RE.test(m[1]) && m[1].split(/\s+/).length <= 8) {
    return { role: tidy(m[1]), company: tidy(m[2]), location: tidy(m[3]) };
  }
  return null;
}

function findCity(text: string): string {
  const seen: string[] = [];
  for (const m of text.matchAll(CITY_RE)) {
    const city = m[1];
    if (!seen.some((s) => s.toLowerCase() === city.toLowerCase())) seen.push(city);
    if (seen.length === 3) break;
  }
  return seen.join(", ");
}

function findExperience(text: string): string {
  const m =
    /\b(\d{1,2}(?:\.\d)?\s*(?:-|–|to)\s*\d{1,2}(?:\.\d)?\s*\+?\s*(?:years?|yrs?|y)\b|\d{1,2}\s*\+\s*(?:years?|yrs?)|\d{1,2}\s*(?:years?|yrs?)(?:\s+of)?\s+(?:experience|exp)|freshers?(?:\s*(?:-|to|\/)\s*\d+\s*(?:years?|yrs?))?)/i.exec(
      text,
    );
  return m ? m[1].replace(/\s+/g, " ") : "";
}

function findSalary(text: string): string {
  const m =
    /((?:₹|rs\.?|inr)\s*\d[\d,.]*\s*(?:(?:-|–|to)\s*(?:₹|rs\.?|inr)?\s*\d[\d,.]*)?\s*(?:lpa|lakhs?|l|k|cr|per annum|pa|\/month|per month)?|\d+(?:\.\d+)?\s*(?:(?:-|–|to)\s*\d+(?:\.\d+)?\s*)?(?:lpa|lakhs? per annum|l\.p\.a\.?))/i.exec(
      text,
    );
  return m ? m[1].trim() : "";
}

function titleCase(slug: string): string {
  return slug
    .split(/[-_.]+/)
    .filter(Boolean)
    .map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

/** "https://careers.qualcomm.com/..." → "Qualcomm"; empty when the host is a generic job board. */
export function companyFromUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "";
  }
  const host = u.hostname.toLowerCase().replace(/^www\d?\./, "");
  const segs = u.pathname.split("/").filter(Boolean);
  if (ATS_PATH_HOSTS.test(host)) return segs[0] ? titleCase(decodeURIComponent(segs[0])) : "";
  const sub = ATS_SUBDOMAIN_HOSTS.exec(host);
  if (sub) return titleCase(sub[1]);
  if (GENERIC_HOSTS.test(host)) return "";
  const labels = host.split(".");
  if (labels.length < 2) return "";
  let i = labels.length - 2;
  if (labels.length >= 3 && /^(?:co|com|org|net|ac|gov|edu)$/.test(labels[i]) && labels[labels.length - 1].length === 2) i--;
  const name = labels[i];
  if (!name || /^(?:careers?|jobs?|apply|hiring|join|work|recruit|talent)$/.test(name)) return "";
  return titleCase(name);
}

// ---------------------------------------------------------------------------
// Finalising

function finalize(block: Block): ParsedJob[] {
  const looseText = block.loose.map((l) => l.text);
  const allText = block.lines.map((l) => l.text).join("\n");
  const f = { ...block.fields };
  let roles = block.roles;

  // Free text: look for "X is hiring Y" style sentences.
  if (!f.company || !f.role) {
    for (const t of looseText) {
      const hit = extractFreeText(t.replace(URL_RE, "").trim());
      if (!hit) continue;
      if (!f.company && hit.company) f.company = hit.company;
      if (!f.role && hit.role) {
        f.role = hit.role;
        roles = [hit.role];
      }
      if (!f.location && hit.location) f.location = hit.location;
      break;
    }
  }

  const urls = [...allText.matchAll(URL_RE)].map((m) => normalizeUrl(m[0]));

  // A bare list of links: one job per link.
  if (!block.hasKeys && !f.company && !f.role && urls.length > 1) {
    const textLines = looseText.filter((t) => t.replace(URL_RE, "").trim().length > 0);
    if (textLines.length === 0) {
      return urls.map((url) => build({ apply_link: url }, ""));
    }
  }

  if (!f.apply_link && urls[0]) f.apply_link = urls[0];
  if (!f.location) f.location = findCity(allText);
  if (!f.experience_required) f.experience_required = findExperience(allText);
  if (!f.salary_range) f.salary_range = findSalary(allText);

  const extra = block.hasKeys
    ? block.loose.map((l) => (l.bulleted ? `• ${l.text}` : l.text)).filter((t) => t && !isOnlyUrl(t))
    : [];
  const jd = [...block.jd, ...extra].join("\n").trim() || (!block.hasKeys ? looseText.filter((t) => !isOnlyUrl(t)).join("\n") : "");

  if (!f.company && !f.apply_link && !(block.hasKeys && f.role)) return [];

  const list = roles.length > 1 ? roles : [f.role ?? ""];
  return list.map((role) => build({ ...f, role }, jd));
}

function isOnlyUrl(t: string): boolean {
  return t.replace(URL_RE, "").replace(/[\s:\-–—|]+/g, "").length === 0;
}

function build(f: Partial<Record<ParsedField, string>>, jd: string): ParsedJob {
  const job: ParsedJob = {
    company: tidy(f.company),
    role: tidy(f.role),
    location: tidy(f.location),
    experience_required: tidy(f.experience_required),
    salary_range: tidy(f.salary_range),
    apply_link: (f.apply_link ?? "").trim(),
    jd: jd.trim(),
    warnings: [],
  };
  if (!job.company && job.apply_link) job.company = companyFromUrl(job.apply_link);
  if (!job.company) job.warnings.push("Company missing");
  if (!job.apply_link) job.warnings.push("No apply link");
  else if (!/^https?:\/\//i.test(job.apply_link)) job.warnings.push("Link isn't a full http(s) URL");
  return job;
}

export function parseJobPosts(input: string): ParsedJob[] {
  if (!input.trim()) return [];
  return segment(input).flatMap(finalize);
}

// ---------------------------------------------------------------------------
// Duplicates

const TRACKING_PARAMS = /^(?:utm_\w+|ref|refid|referrer|source|src|trk|trackingid|refurl|gh_src|lever-source|fbclid|gclid|si|share_id)$/i;

/** Canonical form of an apply link for duplicate detection. */
export function normalizeLink(link: string): string {
  const raw = link.trim();
  if (!raw) return "";
  try {
    const u = new URL(/^www\./i.test(raw) ? `https://${raw}` : raw);
    const params = [...u.searchParams.entries()].filter(([k]) => !TRACKING_PARAMS.test(k));
    const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
    const path = u.pathname.replace(/\/+$/, "");
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${path}${query}`;
  } catch {
    return raw.toLowerCase().replace(/\/+$/, "");
  }
}

export interface DuplicateInfo {
  /** Already on the board: the existing job's company. */
  existing?: string;
  /** Repeats an earlier item in the same paste. */
  inBatch?: boolean;
}

/**
 * For each parsed job, whether its apply_link is already tracked or repeated in this batch.
 * Two jobs that share a link but name different roles (one post listing several roles behind a
 * single careers page) are not duplicates of each other.
 */
export function findDuplicates(
  parsed: Pick<ParsedJob, "apply_link" | "role">[],
  existing: { apply_link: string; company: string; role?: string }[],
): (DuplicateInfo | null)[] {
  const sameRole = (a = "", b = "") => !a.trim() || !b.trim() || a.trim().toLowerCase() === b.trim().toLowerCase();
  const known = new Map<string, { company: string; role?: string }[]>();
  for (const j of existing) {
    const key = normalizeLink(j.apply_link);
    if (key) known.set(key, [...(known.get(key) ?? []), j]);
  }
  const seen = new Map<string, string[]>();
  return parsed.map((p) => {
    const key = normalizeLink(p.apply_link);
    if (!key) return null;
    const hit = known.get(key)?.find((j) => sameRole(j.role, p.role));
    if (hit) return { existing: hit.company };
    const roles = seen.get(key) ?? [];
    const repeat = roles.some((r) => sameRole(r, p.role));
    seen.set(key, [...roles, p.role]);
    return repeat ? { inBatch: true } : null;
  });
}
