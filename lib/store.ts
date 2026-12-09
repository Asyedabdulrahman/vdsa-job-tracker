/**
 * Job repository.
 *
 * Components talk only to the `JobRepository` interface. Phase 1 ships a localStorage
 * implementation; Phase 2 can swap in an HTTP client backed by Neon/Postgres by exporting a
 * different `jobRepository` here, without touching any component.
 */
import { todayLocal } from "./date";
import { applyPatch, byPosition, stampsApplied } from "./jobs";
import { EMPTY_FIELDS, FIELD_KEYS, STATUSES, type Job, type JobFields, type JobPatch, type Status } from "./types";

export type NewJob = Partial<JobFields> & { company: string; status?: Status; source_post_id?: string };

/** Where to put a card in its column. */
export type Placement = "top" | "end" | { before: string };

export interface JobRepository {
  list(): Promise<Job[]>;
  /** New jobs go to the top of their column, in the order given. */
  createMany(items: NewJob[]): Promise<Job[]>;
  update(id: string, patch: JobPatch): Promise<Job>;
  move(id: string, status: Status, placement: Placement): Promise<Job>;
  remove(id: string): Promise<Job>;
  /** Put back a job removed earlier (undo), keeping its id and slot. */
  restore(job: Job): Promise<Job>;
  /** Called when data changes outside this tab. Returns an unsubscribe function. */
  subscribe(onChange: () => void): () => void;
}

const STORAGE_KEY = "vdsa-job-tracker:v1";

interface Snapshot {
  version: 1;
  jobs: Job[];
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function sanitize(raw: unknown): Job | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.company !== "string") return null;
  const job = { ...EMPTY_FIELDS } as Job;
  for (const k of FIELD_KEYS) job[k] = typeof r[k] === "string" ? (r[k] as string) : "";
  job.id = r.id;
  job.status = STATUSES.includes(r.status as Status) ? (r.status as Status) : "saved";
  job.position = typeof r.position === "number" ? r.position : 0;
  const now = new Date().toISOString();
  job.created_at = typeof r.created_at === "string" ? r.created_at : now;
  job.updated_at = typeof r.updated_at === "string" ? r.updated_at : job.created_at;
  job.source_post_id = typeof r.source_post_id === "string" ? r.source_post_id : "";
  return job;
}

/** Renumber positions 0..n-1 within each column. */
function normalize(jobs: Job[]): Job[] {
  const out: Job[] = [];
  for (const status of STATUSES) {
    jobs
      .filter((j) => j.status === status)
      .sort(byPosition)
      .forEach((j, i) => out.push(j.position === i ? j : { ...j, position: i }));
  }
  return out;
}

export class LocalStorageJobRepository implements JobRepository {
  constructor(
    private readonly storage: Pick<Storage, "getItem" | "setItem"> | null = typeof window !== "undefined"
      ? window.localStorage
      : null,
    private readonly key = STORAGE_KEY,
  ) {}

  private read(): Job[] {
    if (!this.storage) return [];
    const text = this.storage.getItem(this.key);
    if (!text) return [];
    try {
      const data = JSON.parse(text) as Partial<Snapshot>;
      const jobs = Array.isArray(data.jobs) ? data.jobs.map(sanitize).filter((j): j is Job => !!j) : [];
      return normalize(jobs);
    } catch {
      // Keep the unreadable copy around rather than silently losing it.
      this.storage.setItem(`${this.key}:corrupt:${Date.now()}`, text);
      return [];
    }
  }

  private write(jobs: Job[]): Job[] {
    const normalized = normalize(jobs);
    this.storage?.setItem(this.key, JSON.stringify({ version: 1, jobs: normalized } satisfies Snapshot));
    return normalized;
  }

  private find(jobs: Job[], id: string): Job {
    const job = jobs.find((j) => j.id === id);
    if (!job) throw new Error(`Job ${id} not found`);
    return job;
  }

  async list(): Promise<Job[]> {
    return this.read();
  }

  async createMany(items: NewJob[]): Promise<Job[]> {
    const now = new Date().toISOString();
    const today = todayLocal();
    const created = items.map((item, i): Job => {
      const status = item.status ?? "saved";
      const job: Job = {
        ...EMPTY_FIELDS,
        ...item,
        company: item.company.trim(),
        source_post_id: item.source_post_id ?? "",
        id: newId(),
        status,
        position: -items.length + i, // ahead of everything already in the column
        created_at: now,
        updated_at: now,
      };
      if (stampsApplied(status) && !job.applied_on) job.applied_on = today;
      return job;
    });
    const saved = this.write([...created, ...this.read()]);
    const ids = new Set(created.map((c) => c.id));
    return saved.filter((j) => ids.has(j.id));
  }

  async update(id: string, patch: JobPatch): Promise<Job> {
    const jobs = this.read();
    const current = this.find(jobs, id);
    let next = applyPatch(current, patch, todayLocal(), new Date().toISOString());
    if (patch.status && patch.status !== current.status) next = { ...next, position: -1 }; // top of new column
    const saved = this.write(jobs.map((j) => (j.id === id ? next : j)));
    return this.find(saved, id);
  }

  async move(id: string, status: Status, placement: Placement): Promise<Job> {
    const jobs = this.read();
    const current = this.find(jobs, id);
    const moved = applyPatch(current, { status }, todayLocal(), new Date().toISOString());
    const others = jobs.filter((j) => j.id !== id);
    const column = others.filter((j) => j.status === status).sort(byPosition);
    let index = placement === "top" ? 0 : column.length;
    if (typeof placement === "object") {
      const at = column.findIndex((j) => j.id === placement.before);
      if (at >= 0) index = at;
    }
    column.splice(index, 0, moved);
    const reordered = column.map((j, i) => ({ ...j, position: i }));
    const saved = this.write([...others.filter((j) => j.status !== status), ...reordered]);
    return this.find(saved, id);
  }

  async remove(id: string): Promise<Job> {
    const jobs = this.read();
    const job = this.find(jobs, id);
    this.write(jobs.filter((j) => j.id !== id));
    return job;
  }

  async restore(job: Job): Promise<Job> {
    const jobs = this.read().filter((j) => j.id !== job.id);
    // Slot it back in just ahead of whatever now holds its old position.
    const shifted = jobs.map((j) =>
      j.status === job.status && j.position >= job.position ? { ...j, position: j.position + 1 } : j,
    );
    const saved = this.write([...shifted, job]);
    return this.find(saved, job.id);
  }

  subscribe(onChange: () => void): () => void {
    if (typeof window === "undefined") return () => {};
    const handler = (e: StorageEvent) => {
      if (e.key === this.key) onChange();
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }
}

export const jobRepository: JobRepository = new LocalStorageJobRepository();
