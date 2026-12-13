/**
 * Job requirements and the match score.
 *
 * The score is deliberately simple and explainable: members see exactly why a job fits.
 *   skills 50% · experience 25% · location 15% · role type 10%
 * When a post names no skills, the other parts share the weight and the result says so.
 */
import { findSkills, normalizeSkills } from "./skills";

export type RoleFamily =
  | "backend"
  | "frontend"
  | "fullstack"
  | "mobile"
  | "data"
  | "ml"
  | "devops"
  | "qa"
  | "embedded"
  | "sde";

export const ROLE_FAMILY_LABEL: Record<RoleFamily, string> = {
  backend: "Backend",
  frontend: "Frontend",
  fullstack: "Full stack",
  mobile: "Mobile",
  data: "Data",
  ml: "ML / AI",
  devops: "DevOps / Cloud",
  qa: "QA / Testing",
  embedded: "Embedded",
  sde: "Software engineer",
};

export interface PostRequirements {
  /** Must-have skills, canonical names. */
  skills: string[];
  niceToHave: string[];
  expMin: number | null;
  expMax: number | null;
  /** Cities named in the post (lower-case). */
  locations: string[];
  remote: boolean;
  roleFamily: RoleFamily;
  /** "ai" when read by the AI, "keywords" when read with the skills list. */
  source: "ai" | "keywords";
}

/** What the match needs to know about a member. */
export interface MatchProfile {
  skills: string[];
  yearsExperience: number;
  locations: string[];
  openToRemote: boolean;
  targetRoles: string[];
}

export type Fit = "fit" | "partial" | "miss" | "unknown";

export interface MatchBreakdown {
  score: number;
  label: MatchLabel;
  matched: string[];
  missing: string[];
  niceMatched: string[];
  niceMissing: string[];
  experience: Fit;
  location: Fit;
  role: Fit;
  /** True when the post names no skills, so the score rests on experience, location and role only. */
  limited: boolean;
}

export type MatchLabel = "Strong fit" | "Good fit" | "Stretch" | "Low fit";

export function matchLabel(score: number): MatchLabel {
  return score >= 80 ? "Strong fit" : score >= 60 ? "Good fit" : score >= 40 ? "Stretch" : "Low fit";
}

// ---------------------------------------------------------------------------
// Reading a post

/** "2-5 yrs", "3+ years", "0 - 2", "Freshers", "5 years" → min/max years. */
export function parseExperience(text: string): { min: number | null; max: number | null } {
  const t = (text || "").toLowerCase();
  if (!t.trim()) return { min: null, max: null };
  if (/\bfresher|\bentry[- ]level|\bgraduate\b|\bintern/.test(t) && !/\d/.test(t)) return { min: 0, max: 1 };
  const range = t.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)/);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const plus = t.match(/(\d+(?:\.\d+)?)\s*\+/);
  if (plus) return { min: Number(plus[1]), max: null };
  const single = t.match(/(\d+(?:\.\d+)?)\s*(?:yrs?|years?)/);
  if (single) return { min: Number(single[1]), max: Number(single[1]) + 2 };
  return { min: null, max: null };
}

const FAMILY_RULES: [RoleFamily, RegExp][] = [
  ["ml", /\b(machine learning|ml|ai|data scien|deep learning|nlp|computer vision|llm|genai)\b/i],
  ["data", /\b(data (engineer|analyst)|analytics|bi developer|etl|big data|business analyst)\b/i],
  ["devops", /\b(devops|sre|site reliability|cloud engineer|platform engineer|infrastructure)\b/i],
  ["qa", /\b(qa|sdet|test(ing)? engineer|quality|automation tester)\b/i],
  ["mobile", /\b(android|ios|mobile|flutter|react native)\b/i],
  ["embedded", /\b(embedded|firmware|vlsi|hardware|rtos)\b/i],
  ["fullstack", /\b(full[ -]?stack|mern|mean)\b/i],
  ["frontend", /\b(front[ -]?end|ui developer|ui engineer|react developer|angular developer|web developer)\b/i],
  ["backend", /\b(back[ -]?end|java developer|python developer|node(\.js)? developer|golang developer|api)\b/i],
];

/** Which kind of role a title (or a member's target role) describes. */
export function roleFamily(text: string): RoleFamily {
  for (const [family, re] of FAMILY_RULES) if (re.test(text)) return family;
  return "sde";
}

const NICE_LINE = /(nice to have|good to have|preferred|bonus|a plus|plus point|added advantage|desirable)/i;
const CITIES = [
  "bengaluru",
  "bangalore",
  "hyderabad",
  "chennai",
  "pune",
  "mumbai",
  "delhi",
  "gurgaon",
  "gurugram",
  "noida",
  "kolkata",
  "ahmedabad",
  "kochi",
  "coimbatore",
  "trivandrum",
  "thiruvananthapuram",
  "jaipur",
  "indore",
  "mysore",
  "madurai",
];
const CITY_ALIAS: Record<string, string> = { bangalore: "bengaluru", gurgaon: "gurugram", trivandrum: "thiruvananthapuram" };

export function normalizeCity(c: string): string {
  const k = c.trim().toLowerCase();
  return CITY_ALIAS[k] ?? k;
}

export function citiesIn(text: string): string[] {
  const t = text.toLowerCase();
  return [...new Set(CITIES.filter((c) => new RegExp(`\\b${c}\\b`).test(t)).map(normalizeCity))];
}

/** Read a post's requirements with the skills list (no AI). */
export function extractRequirements(post: { role: string; jd: string; location: string; experience_required: string }): PostRequirements {
  const lines = (post.jd || "").split(/\n+/);
  const niceText = lines.filter((l) => NICE_LINE.test(l)).join("\n");
  const mainText = [post.role, ...lines.filter((l) => !NICE_LINE.test(l))].join("\n");
  const skills = findSkills(mainText).filter((s) => !["Communication", "Agile"].includes(s));
  const nice = findSkills(niceText).filter((s) => !skills.includes(s));
  const exp = parseExperience(post.experience_required || post.jd);
  const loc = `${post.location} ${post.jd}`;
  return {
    skills: skills.slice(0, 12),
    niceToHave: nice.slice(0, 8),
    expMin: exp.min,
    expMax: exp.max,
    locations: citiesIn(post.location || loc),
    remote: /\b(remote|work from home|wfh|anywhere in india)\b/i.test(loc),
    roleFamily: roleFamily(`${post.role} ${post.jd.slice(0, 200)}`),
    source: "keywords",
  };
}

/** Clean up requirements that came from the AI, so they match the skills list. */
export function tidyRequirements(r: Partial<PostRequirements>, fallback: PostRequirements): PostRequirements {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 50 ? v : null);
  const families = Object.keys(ROLE_FAMILY_LABEL) as RoleFamily[];
  return {
    skills: normalizeSkills(Array.isArray(r.skills) ? r.skills.map(String) : fallback.skills).slice(0, 12),
    niceToHave: normalizeSkills(Array.isArray(r.niceToHave) ? r.niceToHave.map(String) : fallback.niceToHave).slice(0, 8),
    expMin: num(r.expMin) ?? fallback.expMin,
    expMax: num(r.expMax) ?? fallback.expMax,
    locations: Array.isArray(r.locations) ? r.locations.map((c) => normalizeCity(String(c))).filter(Boolean) : fallback.locations,
    remote: typeof r.remote === "boolean" ? r.remote : fallback.remote,
    roleFamily: families.includes(r.roleFamily as RoleFamily) ? (r.roleFamily as RoleFamily) : fallback.roleFamily,
    source: "ai",
  };
}

// ---------------------------------------------------------------------------
// Scoring

function experienceFit(years: number, min: number | null, max: number | null): { fit: Fit; points: number } {
  if (min === null && max === null) return { fit: "unknown", points: 0.7 };
  const lo = min ?? 0;
  const hi = max ?? Infinity;
  if (years >= lo && years <= hi) return { fit: "fit", points: 1 };
  const gap = years < lo ? lo - years : years - hi;
  if (gap <= 1) return { fit: "partial", points: 0.6 };
  if (years > hi && gap <= 3) return { fit: "partial", points: 0.5 };
  return { fit: "miss", points: years < lo ? Math.max(0, 0.3 - (gap - 1) * 0.1) : 0.2 };
}

function locationFit(req: PostRequirements, p: MatchProfile): { fit: Fit; points: number } {
  if (req.remote && p.openToRemote) return { fit: "fit", points: 1 };
  if (req.locations.length === 0) return { fit: "unknown", points: 0.7 };
  const mine = p.locations.map(normalizeCity);
  if (mine.length === 0) return { fit: "unknown", points: 0.6 };
  if (req.locations.some((c) => mine.includes(c))) return { fit: "fit", points: 1 };
  return { fit: "miss", points: 0.2 };
}

function roleFit(req: PostRequirements, p: MatchProfile): { fit: Fit; points: number } {
  if (p.targetRoles.length === 0) return { fit: "unknown", points: 0.7 };
  const families = p.targetRoles.map(roleFamily);
  if (families.includes(req.roleFamily)) return { fit: "fit", points: 1 };
  const generic = req.roleFamily === "sde" || families.includes("sde");
  const near =
    (req.roleFamily === "fullstack" && (families.includes("backend") || families.includes("frontend"))) ||
    ((req.roleFamily === "backend" || req.roleFamily === "frontend") && families.includes("fullstack")) ||
    (req.roleFamily === "ml" && families.includes("data")) ||
    (req.roleFamily === "data" && families.includes("ml"));
  if (generic || near) return { fit: "partial", points: 0.7 };
  return { fit: "miss", points: 0.2 };
}

export function scoreMatch(req: PostRequirements, p: MatchProfile): MatchBreakdown {
  const mine = new Set(p.skills.map((s) => s.toLowerCase()));
  const has = (s: string) => mine.has(s.toLowerCase());
  const matched = req.skills.filter(has);
  const missing = req.skills.filter((s) => !has(s));
  const niceMatched = req.niceToHave.filter(has);
  const niceMissing = req.niceToHave.filter((s) => !has(s));

  const exp = experienceFit(p.yearsExperience, req.expMin, req.expMax);
  const loc = locationFit(req, p);
  const role = roleFit(req, p);

  const limited = req.skills.length === 0;
  let score: number;
  if (limited) {
    // No skills named: experience, location and role share the weight (50 / 30 / 20).
    score = exp.points * 50 + loc.points * 30 + role.points * 20;
  } else {
    const skillRatio = matched.length / req.skills.length;
    const niceBonus = req.niceToHave.length ? (niceMatched.length / req.niceToHave.length) * 0.1 : 0;
    score = Math.min(1, skillRatio + niceBonus) * 50 + exp.points * 25 + loc.points * 15 + role.points * 10;
  }
  const rounded = Math.round(Math.max(0, Math.min(100, score)));
  return {
    score: rounded,
    label: matchLabel(rounded),
    matched,
    missing,
    niceMatched,
    niceMissing,
    experience: exp.fit,
    location: loc.fit,
    role: role.fit,
    limited,
  };
}
