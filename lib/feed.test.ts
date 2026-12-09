import { describe, expect, it } from "vitest";
import { inRange, LocalStorageFeedRepository, matchesPost, samplePosts, timeAgo } from "./feed";
import { isNewPost } from "./useFeed";

const now = new Date(2026, 11, 9, 15, 0); // 9 Dec 2026, 3 pm local
const ago = (hours: number) => ({ posted_at: new Date(now.getTime() - hours * 3_600_000).toISOString() });

describe("inRange", () => {
  it("Today is the same calendar day, not the last 24 hours", () => {
    expect(inRange(ago(14), "today", now)).toBe(true); // 1 am today
    expect(inRange(ago(16), "today", now)).toBe(false); // 11 pm yesterday
  });
  it("Last 2 days and Last week count back from now", () => {
    expect(inRange(ago(47), "2d", now)).toBe(true);
    expect(inRange(ago(49), "2d", now)).toBe(false);
    expect(inRange(ago(24 * 7 - 1), "week", now)).toBe(true);
    expect(inRange(ago(24 * 8), "week", now)).toBe(false);
  });
  it("Recent shows everything", () => {
    expect(inRange(ago(24 * 90), "recent", now)).toBe(true);
    expect(inRange({ posted_at: "garbage" }, "today", now)).toBe(false);
  });
});

describe("timeAgo", () => {
  it("reads naturally", () => {
    expect(timeAgo(ago(0).posted_at, now)).toBe("Just now");
    expect(timeAgo(ago(0.5).posted_at, now)).toBe("30m ago");
    expect(timeAgo(ago(3).posted_at, now)).toBe("3h ago");
    expect(timeAgo(ago(20).posted_at, now)).toBe("Yesterday");
    expect(timeAgo(ago(24 * 4).posted_at, now)).toBe("4d ago");
    expect(timeAgo(ago(24 * 20).posted_at, now)).toMatch(/Nov/);
  });
});

describe("matchesPost / isNewPost", () => {
  const post = { ...samplePosts(now)[0] };
  it("searches company, role and location", () => {
    expect(matchesPost(post, "jpmorgan")).toBe(true);
    expect(matchesPost(post, "hyderabad")).toBe(true);
    expect(matchesPost(post, "chennai")).toBe(false);
  });
  it("marks posts newer than the last visit", () => {
    expect(isNewPost({ ...post, ...ago(1) }, ago(2).posted_at, now)).toBe(true);
    expect(isNewPost({ ...post, ...ago(3) }, ago(2).posted_at, now)).toBe(false);
    expect(isNewPost({ ...post, ...ago(5) }, "", now)).toBe(true); // first visit: last 24h
    expect(isNewPost({ ...post, ...ago(5) }, null, now)).toBe(false); // not loaded yet
  });
});

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe("LocalStorageFeedRepository", () => {
  it("seeds samples, publishes newest first, soft-deletes and restores", async () => {
    const repo = new LocalStorageFeedRepository(memoryStorage(), "feed", () => samplePosts(new Date(2020, 0, 1)));
    const seeded = await repo.list();
    expect(seeded.length).toBeGreaterThan(5);

    const [a, b] = await repo.publish([{ company: " Google ", role: "SWE III" }, { company: "Qualcomm" }], "Admin");
    const list = await repo.list();
    expect(list.slice(0, 2).map((p) => p.company)).toEqual(["Google", "Qualcomm"]);
    expect(a.posted_by).toBe("Admin");

    await repo.remove(b.id);
    expect((await repo.list()).some((p) => p.id === b.id)).toBe(false);
    await repo.restore(b.id);
    expect((await repo.list()).some((p) => p.id === b.id)).toBe(true);

    const edited = await repo.update(a.id, { role: "Staff SWE" });
    expect(edited.role).toBe("Staff SWE");
  });
});
