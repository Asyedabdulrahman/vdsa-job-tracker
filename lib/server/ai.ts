import "server-only";
/**
 * Claude, for three small jobs: reading a resume, reading what a job post asks for, and suggesting
 * resume bullet rewrites for a job. Every caller has a keyword fallback, so the app works the same
 * (a little less accurately) without a key, when the API is down, or when a request is declined.
 *
 * Set ANTHROPIC_API_KEY to turn it on. AI_MODEL picks another model (default claude-opus-5-5).
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { ROLE_FAMILY_LABEL, tidyRequirements, type PostRequirements, type RoleFamily } from "../match";
import { tidyParsed, type ParsedResume } from "../resumeParse";

const MODEL = process.env.AI_MODEL || "claude-opus-5-5";

export const aiEnabled = () => process.env.AI_DISABLED !== "true" && !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ timeout: 90_000, maxRetries: 2 }));

/** One structured-output request. Returns null when the model declines or the output doesn't parse. */
async function ask<T extends z.ZodType>(schema: T, system: string, user: string): Promise<z.infer<T> | null> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    // Extraction is routine work: low effort keeps it fast and cheap.
    output_config: { effort: "low", format: betaZodOutputFormat(schema) },
    // If a request is declined by a safety check, the API retries it on a suitable model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages: [{ role: "user", content: user }],
  });
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
  return (response.parsed_output as z.infer<T> | null) ?? null;
}

function logFailure(what: string, e: unknown) {
  if (e instanceof Anthropic.AuthenticationError) console.warn(`[ai] ${what}: the ANTHROPIC_API_KEY was rejected; using keywords.`);
  else if (e instanceof Anthropic.RateLimitError) console.warn(`[ai] ${what}: rate limited; using keywords.`);
  else if (e instanceof Anthropic.APIError) console.warn(`[ai] ${what}: API error ${e.status}; using keywords.`);
  else console.warn(`[ai] ${what} failed; using keywords.`, e);
}

// ---------------------------------------------------------------------------
// Resumes

const ResumeSchema = z.object({
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  location: z.string().describe("City, as written"),
  headline: z.string().describe("Short professional title, e.g. 'Backend developer'"),
  summary: z.string(),
  yearsExperience: z.number().describe("Full-time experience in years; internships count half; 0 for students"),
  skills: z.array(z.string()).describe("Every technical skill, tool, language and framework named"),
  skillGroups: z.array(z.object({ name: z.string(), skills: z.array(z.string()) })),
  experience: z.array(z.object({ title: z.string(), company: z.string(), location: z.string(), dates: z.string(), bullets: z.array(z.string()) })),
  projects: z.array(z.object({ name: z.string(), tech: z.string(), bullets: z.array(z.string()) })),
  education: z.array(z.object({ school: z.string(), degree: z.string(), dates: z.string(), score: z.string() })),
  achievements: z.array(z.string()),
  links: z.object({ linkedin: z.string(), github: z.string(), portfolio: z.string() }),
});

const RESUME_SYSTEM =
  "You read resumes for a job-search community of software engineers in India. Copy facts exactly as written. " +
  "Never invent or infer skills, employers, dates or numbers that are not in the text. Use an empty string or empty list when something is missing.";

/** Read a resume with Claude. Falls back to `fallback` (keyword parsing) on any failure. */
export async function aiReadResume(text: string, fallback: ParsedResume): Promise<{ parsed: ParsedResume; parser: "ai" | "keywords" }> {
  if (!aiEnabled() || text.trim().length < 80) return { parsed: fallback, parser: "keywords" };
  try {
    const out = await ask(ResumeSchema, RESUME_SYSTEM, `Read this resume and fill in the fields.\n\n<resume>\n${text.slice(0, 60_000)}\n</resume>`);
    if (!out) return { parsed: fallback, parser: "keywords" };
    return { parsed: tidyParsed(out, fallback), parser: "ai" };
  } catch (e) {
    logFailure("resume", e);
    return { parsed: fallback, parser: "keywords" };
  }
}

// ---------------------------------------------------------------------------
// Job posts

const families = Object.keys(ROLE_FAMILY_LABEL) as [RoleFamily, ...RoleFamily[]];

const PostSchema = z.object({
  skills: z.array(z.string()).describe("Must-have technical skills, at most 12"),
  niceToHave: z.array(z.string()).describe("Skills marked preferred, good to have or a plus, at most 8"),
  expMin: z.number().nullable().describe("Minimum years of experience, null if not stated"),
  expMax: z.number().nullable().describe("Maximum years of experience, null if not stated"),
  locations: z.array(z.string()).describe("Cities"),
  remote: z.boolean(),
  roleFamily: z.enum(families),
});

/** Read what a job post asks for. Falls back to the keyword reading on any failure. */
export async function aiReadPost(
  post: { company: string; role: string; location: string; experience_required: string; jd: string },
  fallback: PostRequirements,
): Promise<PostRequirements> {
  if (!aiEnabled() || `${post.role} ${post.jd}`.trim().length < 20) return fallback;
  try {
    const out = await ask(
      PostSchema,
      "You read job posts for software engineers. List only what the post states; never add skills it does not name.",
      `<post>\nCompany: ${post.company}\nRole: ${post.role}\nLocation: ${post.location}\nExperience: ${post.experience_required}\n\n${post.jd.slice(0, 20_000)}\n</post>`,
    );
    return out ? tidyRequirements(out, fallback) : fallback;
  } catch (e) {
    logFailure("post", e);
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Tailoring

export interface BulletSuggestion {
  bulletId: string;
  before: string;
  after: string;
  why: string;
}

const SuggestSchema = z.object({
  suggestions: z.array(z.object({ bulletId: z.string(), after: z.string(), why: z.string().describe("One short sentence") })),
});

/**
 * Suggest rewrites of existing bullets so they speak the job's language. Only skills the member
 * confirmed may be added; nothing is invented. Returns [] without AI.
 */
export async function aiSuggestBullets(input: {
  bullets: { id: string; text: string; context: string }[];
  role: string;
  company: string;
  jd: string;
  allowedSkills: string[];
}): Promise<BulletSuggestion[]> {
  const bullets = input.bullets.filter((b) => b.text.trim().length > 15).slice(0, 25);
  if (!aiEnabled() || bullets.length === 0) return [];
  try {
    const out = await ask(
      SuggestSchema,
      "You help software engineers tailor resume bullets to a job. Rewrite at most 5 bullets that would gain the most. " +
        "Keep every fact, number and technology from the original; you may only add skills from the allowed list, and only where the original work plausibly used them. " +
        "Never invent metrics, employers or results. Start with a strong verb, keep it to one line (under 30 words), and use the job's wording where it is honest.",
      [
        `<job>\nRole: ${input.role}\nCompany: ${input.company}\n${input.jd.slice(0, 8_000)}\n</job>`,
        `<allowed_skills>${input.allowedSkills.join(", ")}</allowed_skills>`,
        `<bullets>\n${bullets.map((b) => `[${b.id}] (${b.context}) ${b.text}`).join("\n")}\n</bullets>`,
        "Return suggestions using the bullet ids in square brackets.",
      ].join("\n\n"),
    );
    if (!out) return [];
    const byId = new Map(bullets.map((b) => [b.id, b.text]));
    return out.suggestions
      .filter((s) => byId.has(s.bulletId) && s.after.trim() && s.after.trim() !== byId.get(s.bulletId))
      .slice(0, 5)
      .map((s) => ({ bulletId: s.bulletId, before: byId.get(s.bulletId)!, after: s.after.trim().slice(0, 400), why: s.why.trim().slice(0, 200) }));
  } catch (e) {
    logFailure("suggest", e);
    return [];
  }
}
