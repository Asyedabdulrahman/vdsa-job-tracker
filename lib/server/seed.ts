import "server-only";
/**
 * Starter data for a fresh local database: the sample job posts, so the feed isn't empty.
 * On Neon nothing is seeded unless SEED_SAMPLE_DATA=true.
 */
import { sql } from "drizzle-orm";
import { samplePosts } from "../feed";
import { extractRequirements } from "../match";
import type { DB } from "./db";
import { posts } from "./schema";

export async function seedIfEmpty(db: DB) {
  const wanted = process.env.SEED_SAMPLE_DATA ? process.env.SEED_SAMPLE_DATA === "true" : !process.env.DATABASE_URL;
  if (!wanted) return;
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(posts);
  if (count > 0) return;
  const rows = samplePosts().map((p) => ({
    company: p.company,
    role: p.role,
    location: p.location,
    experienceRequired: p.experience_required,
    salaryRange: p.salary_range,
    applyLink: p.apply_link,
    jd: p.jd,
    requirements: extractRequirements(p),
    postedAt: new Date(p.posted_at),
    postedByName: p.posted_by || "VDSA Admin",
  }));
  await db.insert(posts).values(rows);
}
