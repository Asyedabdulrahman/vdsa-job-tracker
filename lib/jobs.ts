import type { Job, JobPatch, Status } from "./types";

/**
 * Apply a patch to a job, enforcing domain rules:
 * - moving into Applied stamps `applied_on` with today if it is empty.
 */
export function applyPatch(job: Job, patch: JobPatch, today: string, nowIso: string): Job {
  const next: Job = { ...job, ...patch, updated_at: nowIso };
  if (patch.status === "applied" && job.status !== "applied" && !next.applied_on) {
    next.applied_on = today;
  }
  return next;
}

/** Same rule, for a form draft that hasn't been saved yet. */
export function withStatus<T extends { status: Status; applied_on: string }>(
  draft: T,
  status: Status,
  today: string,
): T {
  return {
    ...draft,
    status,
    applied_on: status === "applied" && !draft.applied_on ? today : draft.applied_on,
  };
}

export function isFollowUpDue(
  job: Pick<Job, "next_follow_up" | "status">,
  today: string,
): boolean {
  if (!job.next_follow_up) return false;
  if (job.status === "offer" || job.status === "closed") return false;
  // ISO dates compare correctly as strings.
  return job.next_follow_up <= today;
}

export function matchesQuery(
  job: Pick<Job, "company" | "role" | "location">,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [job.company, job.role, job.location].some((v) => v.toLowerCase().includes(q));
}

/** True only for absolute http(s) URLs: anything else must not become a clickable link. */
export function isSafeHttpUrl(value: string): boolean {
  const v = value.trim();
  if (!/^https?:\/\//i.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function linkHost(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value;
  }
}

export function byPosition(a: Job, b: Job): number {
  return a.position - b.position || b.created_at.localeCompare(a.created_at);
}
