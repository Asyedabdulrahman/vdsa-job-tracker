import "server-only";
/**
 * Matching members to posts. Scores are cheap to compute (pure function over a few hundred posts
 * or a couple of thousand members), so they are computed on request rather than stored.
 */
import { and, eq, inArray } from "drizzle-orm";
import { extractRequirements, scoreMatch, type MatchBreakdown } from "../match";
import { getDb } from "./db";
import { getPost, rowToPost } from "./posts";
import { jobs, memberSkills, members, profiles } from "./schema";

export interface MemberMatch {
  memberId: string;
  name: string;
  email: string;
  breakdown: MatchBreakdown;
  /** The member's card for this post, if they saved it. */
  status: string;
}

/** The members who fit a post best (admins use this to nudge them). */
export async function topMembersForPost(postId: string, limit = 25): Promise<MemberMatch[]> {
  const db = await getDb();
  const post = rowToPost(await getPost(postId));
  const req = post.requirements ?? extractRequirements(post);
  const people = await db
    .select({ id: members.id, name: members.name, email: members.email, onboardedAt: members.onboardedAt, p: profiles })
    .from(members)
    .innerJoin(profiles, eq(profiles.memberId, members.id));
  const ids = people.filter((m) => m.onboardedAt).map((m) => m.id);
  if (!ids.length) return [];
  const skills = await db.select().from(memberSkills).where(and(inArray(memberSkills.memberId, ids), eq(memberSkills.state, "confirmed")));
  const bySkill = new Map<string, string[]>();
  for (const s of skills) bySkill.set(s.memberId, [...(bySkill.get(s.memberId) ?? []), s.skill]);
  const saved = await db.select({ memberId: jobs.memberId, status: jobs.status }).from(jobs).where(eq(jobs.sourcePostId, postId));
  const statusOf = new Map(saved.map((s) => [s.memberId, s.status]));

  return people
    .filter((m) => m.onboardedAt)
    .map((m) => ({
      memberId: m.id,
      name: m.name,
      email: m.email,
      status: statusOf.get(m.id) ?? "",
      breakdown: scoreMatch(req, {
        skills: bySkill.get(m.id) ?? [],
        yearsExperience: m.p.yearsExperience,
        locations: m.p.locations,
        openToRemote: m.p.openToRemote,
        targetRoles: m.p.targetRoles,
      }),
    }))
    .sort((a, b) => b.breakdown.score - a.breakdown.score)
    .slice(0, limit);
}
