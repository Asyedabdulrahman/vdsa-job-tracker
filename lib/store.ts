/**
 * Job repository.
 *
 * Components talk only to the `JobRepository` interface. The app uses `HttpJobRepository`
 * (the member's board in the database). `LocalStorageJobRepository` is the board from before
 * accounts existed: it is read once at first sign-in to import those jobs, and used in tests.
 */
import { announce, api, onRemoteChange } from "./api";
import { todayLocal } from "./date";
import { createJobs, moveJob, normalize, removeJob, restoreJob, updateJob, type Clock, type NewJob, type Placement } from "./jobOps";
import { EMPTY_FIELDS, FIELD_KEYS, STATUSES, type Job, type JobPatch, type Status } from "./types";

export type { NewJob, Placement } from "./jobOps";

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

export function sanitizeJob(raw: unknown): Job | null {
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
  job.resume_doc_id = typeof r.resume_doc_id === "string" ? r.resume_doc_id : "";
  return job;
}

function clock(): Clock {
  return { today: todayLocal(), nowIso: new Date().toISOString(), newId };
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
      const jobs = Array.isArray(data.jobs) ? data.jobs.map(sanitizeJob).filter((j): j is Job => !!j) : [];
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

  async list(): Promise<Job[]> {
    return this.read();
  }

  async createMany(items: NewJob[]): Promise<Job[]> {
    const r = createJobs(this.read(), items, clock());
    this.write(r.jobs);
    return r.created;
  }

  async update(id: string, patch: JobPatch): Promise<Job> {
    const r = updateJob(this.read(), id, patch, clock());
    this.write(r.jobs);
    return r.job;
  }

  async move(id: string, status: Status, placement: Placement): Promise<Job> {
    const r = moveJob(this.read(), id, status, placement, clock());
    this.write(r.jobs);
    return r.job;
  }

  async remove(id: string): Promise<Job> {
    const r = removeJob(this.read(), id);
    this.write(r.jobs);
    return r.job;
  }

  async restore(job: Job): Promise<Job> {
    const r = restoreJob(this.read(), job);
    this.write(r.jobs);
    return r.job;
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

/** The member's board on the server. */
export class HttpJobRepository implements JobRepository {
  private async call<T>(path: string, init?: Parameters<typeof api>[1]): Promise<T> {
    const r = await api<T>(path, init);
    announce("jobs");
    return r;
  }

  async list(): Promise<Job[]> {
    return (await api<{ jobs: Job[] }>("/api/jobs")).jobs;
  }

  async createMany(items: NewJob[]): Promise<Job[]> {
    return (await this.call<{ jobs: Job[] }>("/api/jobs", { body: { items, today: todayLocal() } })).jobs;
  }

  async update(id: string, patch: JobPatch): Promise<Job> {
    return (await this.call<{ job: Job }>(`/api/jobs/${id}`, { method: "PATCH", body: { patch, today: todayLocal() } })).job;
  }

  async move(id: string, status: Status, placement: Placement): Promise<Job> {
    return (await this.call<{ job: Job }>(`/api/jobs/${id}/move`, { body: { status, placement, today: todayLocal() } })).job;
  }

  async remove(id: string): Promise<Job> {
    return (await this.call<{ job: Job }>(`/api/jobs/${id}`, { method: "DELETE" })).job;
  }

  async restore(job: Job): Promise<Job> {
    return (await this.call<{ job: Job }>("/api/jobs/restore", { body: { job } })).job;
  }

  subscribe(onChange: () => void): () => void {
    return onRemoteChange("jobs", onChange);
  }
}

export const jobRepository: JobRepository = new HttpJobRepository();

/** Jobs saved in this browser before accounts existed (for the one-time import). */
export const legacyJobs = () => new LocalStorageJobRepository();
export const LEGACY_IMPORTED_KEY = "vdsa-job-tracker:imported:v1";
