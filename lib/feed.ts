/**
 * The shared job feed: posts the VDSA admins publish for every member.
 *
 * Like `store.ts`, components only see the `FeedRepository` interface. Step 1 keeps the feed in
 * localStorage, seeded with sample posts, so the screens can be tried without an account; step 2
 * swaps in a server-backed repository (Neon Postgres) with the same methods.
 */
import { announce, api, onRemoteChange } from "./api";
import type { PostRequirements } from "./match";
import type { PostFields } from "./types";

export interface FeedPost extends PostFields {
  id: string;
  jd: string;
  /** ISO timestamp. */
  posted_at: string;
  posted_by: string;
  /** ISO timestamp when an admin deleted it, "" while live. Deleted posts leave the feed. */
  deleted_at: string;
  /** What the post asks for (skills, experience, location), read by the server. */
  requirements?: PostRequirements | null;
}

export type NewPost = Partial<PostFields> & { company: string; jd?: string };
export type PostPatch = Partial<PostFields> & { jd?: string };

export interface FeedRepository {
  /** Live posts, newest first. */
  list(): Promise<FeedPost[]>;
  /** Like list, and records this visit; `seenBefore` is the previous visit ("" on the first). */
  open(): Promise<{ posts: FeedPost[]; seenBefore: string }>;
  publish(items: NewPost[], postedBy: string): Promise<FeedPost[]>;
  update(id: string, patch: PostPatch): Promise<FeedPost>;
  /** Soft delete: hides the post from the feed for everyone. */
  remove(id: string): Promise<FeedPost>;
  restore(id: string): Promise<FeedPost>;
  subscribe(onChange: () => void): () => void;
}

/** dataTransfer type used when a feed post is dragged onto the board. */
export const POST_DRAG_TYPE = "application/x-vdsa-post";

// ---------------------------------------------------------------------------
// Filters and labels

export type FeedRange = "recent" | "today" | "2d" | "week";

export const FEED_RANGES: { id: FeedRange; label: string }[] = [
  { id: "recent", label: "Recent" },
  { id: "today", label: "Today" },
  { id: "2d", label: "Last 2 days" },
  { id: "week", label: "Last week" },
];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function sameLocalDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Whether a post falls inside the chosen range. "Recent" shows everything, newest first. */
export function inRange(post: Pick<FeedPost, "posted_at">, range: FeedRange, now: Date = new Date()): boolean {
  const t = new Date(post.posted_at);
  if (Number.isNaN(t.getTime())) return range === "recent";
  const age = now.getTime() - t.getTime();
  switch (range) {
    case "recent":
      return true;
    case "today":
      return sameLocalDay(t, now);
    case "2d":
      return age <= 2 * DAY;
    case "week":
      return age <= 7 * DAY;
  }
}

/** "Just now", "12m ago", "3h ago", "Yesterday", "4d ago", then a date. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return "";
  const age = now.getTime() - t.getTime();
  if (age < 60_000) return "Just now";
  if (age < HOUR) return `${Math.floor(age / 60_000)}m ago`;
  if (sameLocalDay(t, now)) return `${Math.floor(age / HOUR)}h ago`;
  const yesterday = new Date(now.getTime() - DAY);
  if (sameLocalDay(t, yesterday)) return "Yesterday";
  if (age < 7 * DAY) return `${Math.max(2, Math.round(age / DAY))}d ago`;
  return t.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function matchesPost(post: PostFields, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [post.company, post.role, post.location].some((v) => v.toLowerCase().includes(q));
}

// ---------------------------------------------------------------------------
// Sample posts for step 1, spread over the last two weeks so every filter has something.

const SAMPLE: (NewPost & { hoursAgo: number })[] = [
  {
    hoursAgo: 1,
    company: "JPMorgan Chase",
    role: "Software Engineer II — Java",
    location: "Hyderabad",
    experience_required: "2-5 yrs",
    apply_link: "https://careers.jpmorgan.com/in/en/students/programs",
    jd: "Build and run payment services used across the bank.\n\nRequirements:\n• 2+ years with Java and Spring Boot\n• REST APIs, SQL, and AWS basics\n• Comfortable with CI/CD and unit testing",
  },
  {
    hoursAgo: 4,
    company: "Qualcomm",
    role: "XR Software Engineer",
    location: "Bengaluru",
    experience_required: "1-4 yrs",
    apply_link: "https://careers.qualcomm.com/careers",
    jd: "Work on the XR software stack for Snapdragon devices.\n\nSkills: C/C++, Android, computer graphics or computer vision. Multiple positions across levels.",
  },
  { hoursAgo: 7, company: "Zoho", role: "Member Technical Staff", location: "Chennai", experience_required: "0-2 yrs", apply_link: "https://careers.zohocorp.com/jobs/Careers" },
  { hoursAgo: 27, company: "Atlassian", role: "Senior Frontend Engineer", location: "Bengaluru · Remote", experience_required: "3-6 yrs", salary_range: "35-50 LPA", apply_link: "https://www.atlassian.com/company/careers" },
  { hoursAgo: 33, company: "Freshworks", role: "SDE II — Backend", location: "Chennai", experience_required: "3-5 yrs", apply_link: "https://www.freshworks.com/company/careers/" },
  { hoursAgo: 52, company: "Razorpay", role: "Backend Engineer", location: "Bengaluru", experience_required: "2-4 yrs", apply_link: "https://razorpay.com/jobs/" },
  { hoursAgo: 80, company: "PayPal", role: "Software Engineer 2", location: "Chennai", experience_required: "2-4 yrs", apply_link: "https://careers.pypl.com/home/" },
  { hoursAgo: 130, company: "Amazon", role: "SDE I", location: "Hyderabad", experience_required: "0-2 yrs", apply_link: "https://www.amazon.jobs/en/" },
  { hoursAgo: 260, company: "Walmart Global Tech", role: "Software Engineer III", location: "Bengaluru", experience_required: "3-5 yrs", apply_link: "https://careers.walmart.com/" },
];

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function toPost(item: NewPost, postedAt: string, postedBy: string): FeedPost {
  return {
    id: newId(),
    company: item.company.trim(),
    role: item.role ?? "",
    location: item.location ?? "",
    experience_required: item.experience_required ?? "",
    salary_range: item.salary_range ?? "",
    apply_link: item.apply_link ?? "",
    jd: item.jd ?? "",
    posted_at: postedAt,
    posted_by: postedBy,
    deleted_at: "",
  };
}

export function samplePosts(now: Date = new Date()): FeedPost[] {
  return SAMPLE.map(({ hoursAgo, ...item }) => toPost(item, new Date(now.getTime() - hoursAgo * HOUR).toISOString(), "VDSA Admin"));
}

// ---------------------------------------------------------------------------
// localStorage implementation (step 1)

const STORAGE_KEY = "vdsa-job-tracker:feed:v1";
const STRING_KEYS = ["company", "role", "location", "experience_required", "salary_range", "apply_link", "jd", "posted_at", "posted_by", "deleted_at"] as const;

function sanitize(raw: unknown): FeedPost | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.company !== "string" || typeof r.posted_at !== "string") return null;
  const post = { id: r.id } as FeedPost;
  for (const k of STRING_KEYS) post[k] = typeof r[k] === "string" ? (r[k] as string) : "";
  return post;
}

const newestFirst = (a: FeedPost, b: FeedPost) => b.posted_at.localeCompare(a.posted_at);

export class LocalStorageFeedRepository implements FeedRepository {
  constructor(
    private readonly storage: Pick<Storage, "getItem" | "setItem"> | null = typeof window !== "undefined" ? window.localStorage : null,
    private readonly key = STORAGE_KEY,
    private readonly seed: () => FeedPost[] = () => samplePosts(),
  ) {}

  /** Every post, deleted ones included. Seeds the sample feed on first use. */
  private readAll(): FeedPost[] {
    if (!this.storage) return [];
    const text = this.storage.getItem(this.key);
    if (!text) return this.write(this.seed());
    try {
      const data = JSON.parse(text) as { posts?: unknown[] };
      return Array.isArray(data.posts) ? data.posts.map(sanitize).filter((p): p is FeedPost => !!p) : [];
    } catch {
      this.storage.setItem(`${this.key}:corrupt:${Date.now()}`, text);
      return this.write(this.seed());
    }
  }

  private write(posts: FeedPost[]): FeedPost[] {
    this.storage?.setItem(this.key, JSON.stringify({ version: 1, posts }));
    return posts;
  }

  private change(id: string, fn: (p: FeedPost) => FeedPost): FeedPost {
    const all = this.readAll();
    const current = all.find((p) => p.id === id);
    if (!current) throw new Error(`Post ${id} not found`);
    const next = fn(current);
    this.write(all.map((p) => (p.id === id ? next : p)));
    return next;
  }

  async list(): Promise<FeedPost[]> {
    return this.readAll().filter((p) => !p.deleted_at).sort(newestFirst);
  }

  async open(): Promise<{ posts: FeedPost[]; seenBefore: string }> {
    return { posts: await this.list(), seenBefore: "" };
  }

  async publish(items: NewPost[], postedBy: string): Promise<FeedPost[]> {
    // Keep the pasted order on screen: the first item gets the newest timestamp.
    const now = Date.now();
    const created = items.map((item, i) => toPost(item, new Date(now - i).toISOString(), postedBy));
    this.write([...created, ...this.readAll()]);
    return created;
  }

  async update(id: string, patch: PostPatch): Promise<FeedPost> {
    return this.change(id, (p) => ({ ...p, ...patch, company: (patch.company ?? p.company).trim() }));
  }

  async remove(id: string): Promise<FeedPost> {
    return this.change(id, (p) => ({ ...p, deleted_at: new Date().toISOString() }));
  }

  async restore(id: string): Promise<FeedPost> {
    return this.change(id, (p) => ({ ...p, deleted_at: "" }));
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

/** The shared feed on the server. Publishing, editing and deleting need an admin. */
export class HttpFeedRepository implements FeedRepository {
  async list(): Promise<FeedPost[]> {
    return (await api<{ posts: FeedPost[] }>("/api/posts")).posts;
  }

  async open(): Promise<{ posts: FeedPost[]; seenBefore: string }> {
    const r = await api<{ posts: FeedPost[]; seenBefore: string | null }>("/api/posts?visit=1");
    return { posts: r.posts, seenBefore: r.seenBefore ?? "" };
  }

  async publish(items: NewPost[]): Promise<FeedPost[]> {
    const r = await api<{ posts: FeedPost[] }>("/api/posts", { body: { items } });
    announce("posts");
    return r.posts;
  }

  async update(id: string, patch: PostPatch): Promise<FeedPost> {
    const r = await api<{ post: FeedPost }>(`/api/posts/${id}`, { method: "PATCH", body: { patch } });
    announce("posts");
    return r.post;
  }

  async remove(id: string): Promise<FeedPost> {
    const r = await api<{ post: FeedPost }>(`/api/posts/${id}`, { method: "DELETE" });
    announce("posts");
    announce("jobs"); // Saved copies were removed from boards.
    return r.post;
  }

  async restore(id: string): Promise<FeedPost> {
    const r = await api<{ post: FeedPost }>(`/api/posts/${id}/restore`, { method: "POST" });
    announce("posts");
    announce("jobs");
    return r.post;
  }

  subscribe(onChange: () => void): () => void {
    return onRemoteChange("posts", onChange);
  }
}

export const feedRepository: FeedRepository = new HttpFeedRepository();
