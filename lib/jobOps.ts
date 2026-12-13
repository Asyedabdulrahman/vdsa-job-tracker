/**
 * Board operations as pure functions over a member's job list. The browser store and the
 * database repository both use these, so a card moves the same way wherever it is saved.
 */
import { applyPatch, byPosition, stampsApplied } from "./jobs";
import { EMPTY_FIELDS, FIELD_KEYS, STATUSES, type Job, type JobFields, type JobPatch, type Status } from "./types";

export type NewJob = Partial<JobFields> & { company: string; status?: Status; source_post_id?: string; resume_doc_id?: string };

/** Where to put a card in its column. */
export type Placement = "top" | "end" | { before: string };

export interface Clock {
  /** The member's local date, YYYY-MM-DD. */
  today: string;
  nowIso: string;
  newId: () => string;
}

/** Renumber positions 0..n-1 within each column. */
export function normalize(jobs: Job[]): Job[] {
  const out: Job[] = [];
  for (const status of STATUSES) {
    jobs
      .filter((j) => j.status === status)
      .sort(byPosition)
      .forEach((j, i) => out.push(j.position === i ? j : { ...j, position: i }));
  }
  return out;
}

export function find(jobs: Job[], id: string): Job {
  const job = jobs.find((j) => j.id === id);
  if (!job) throw new Error(`Job ${id} not found`);
  return job;
}

/** Only known string fields, trimmed to sane lengths. */
export function cleanFields<T extends Partial<JobFields>>(input: T): Partial<JobFields> {
  const out: Partial<JobFields> = {};
  for (const k of FIELD_KEYS) {
    const v = (input as Record<string, unknown>)[k];
    if (typeof v === "string") out[k] = v.slice(0, k === "jd" || k === "notes" ? 20_000 : 500);
  }
  return out;
}

export function createJobs(jobs: Job[], items: NewJob[], clock: Clock): { jobs: Job[]; created: Job[] } {
  const created = items.map((item, i): Job => {
    const status = STATUSES.includes(item.status as Status) ? (item.status as Status) : "saved";
    const job: Job = {
      ...EMPTY_FIELDS,
      ...cleanFields(item),
      company: (item.company ?? "").trim().slice(0, 200),
      source_post_id: item.source_post_id ?? "",
      resume_doc_id: item.resume_doc_id ?? "",
      id: clock.newId(),
      status,
      position: -items.length + i, // ahead of everything already in the column
      created_at: clock.nowIso,
      updated_at: clock.nowIso,
    };
    if (stampsApplied(status) && !job.applied_on) job.applied_on = clock.today;
    return job;
  });
  const next = normalize([...created, ...jobs]);
  const ids = new Set(created.map((c) => c.id));
  return { jobs: next, created: next.filter((j) => ids.has(j.id)) };
}

export function updateJob(jobs: Job[], id: string, patch: JobPatch, clock: Clock): { jobs: Job[]; job: Job } {
  const current = find(jobs, id);
  const clean: JobPatch = { ...cleanFields(patch) };
  if (patch.status && STATUSES.includes(patch.status)) clean.status = patch.status;
  if (typeof patch.resume_doc_id === "string") clean.resume_doc_id = patch.resume_doc_id.slice(0, 64);
  let next = applyPatch(current, clean, clock.today, clock.nowIso);
  if (clean.status && clean.status !== current.status) next = { ...next, position: -1 }; // top of new column
  const all = normalize(jobs.map((j) => (j.id === id ? next : j)));
  return { jobs: all, job: find(all, id) };
}

export function moveJob(jobs: Job[], id: string, status: Status, placement: Placement, clock: Clock): { jobs: Job[]; job: Job } {
  const current = find(jobs, id);
  const moved = applyPatch(current, { status }, clock.today, clock.nowIso);
  const others = jobs.filter((j) => j.id !== id);
  const column = others.filter((j) => j.status === status).sort(byPosition);
  let index = placement === "top" ? 0 : column.length;
  if (typeof placement === "object") {
    const at = column.findIndex((j) => j.id === placement.before);
    if (at >= 0) index = at;
  }
  column.splice(index, 0, moved);
  const reordered = column.map((j, i) => ({ ...j, position: i }));
  const all = normalize([...others.filter((j) => j.status !== status), ...reordered]);
  return { jobs: all, job: find(all, id) };
}

export function removeJob(jobs: Job[], id: string): { jobs: Job[]; job: Job } {
  const job = find(jobs, id);
  return { jobs: normalize(jobs.filter((j) => j.id !== id)), job };
}

/** Put back a job removed earlier (undo), just ahead of whatever now holds its old slot. */
export function restoreJob(jobs: Job[], job: Job): { jobs: Job[]; job: Job } {
  const rest = jobs.filter((j) => j.id !== job.id);
  const shifted = rest.map((j) => (j.status === job.status && j.position >= job.position ? { ...j, position: j.position + 1 } : j));
  const all = normalize([...shifted, job]);
  return { jobs: all, job: find(all, job.id) };
}
