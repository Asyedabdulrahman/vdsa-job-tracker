import { beforeEach, describe, expect, it } from "vitest";
import { csvCell, jobsToCsv } from "./csv";
import { todayLocal } from "./date";
import { applyPatch, isFollowUpDue, isSafeHttpUrl, matchesQuery, withStatus } from "./jobs";
import { LocalStorageJobRepository } from "./store";
import { EMPTY_FIELDS, type Job } from "./types";

const job = (over: Partial<Job> = {}): Job => ({
  ...EMPTY_FIELDS,
  id: "1",
  company: "Acme",
  status: "saved",
  position: 0,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  source_post_id: "",
  ...over,
});

describe("status rules", () => {
  it("stamps applied_on when moving to Applied and it is empty", () => {
    expect(applyPatch(job(), { status: "applied" }, "2026-12-08", "now").applied_on).toBe("2026-12-08");
  });
  it("keeps an existing applied_on", () => {
    expect(applyPatch(job({ applied_on: "2026-11-01" }), { status: "applied" }, "2026-12-08", "now").applied_on).toBe(
      "2026-11-01",
    );
  });
  it("applies to form drafts too", () => {
    expect(withStatus({ status: "saved" as const, applied_on: "" }, "applied", "2026-12-08").applied_on).toBe("2026-12-08");
  });
  it("uses the local date", () => {
    expect(todayLocal(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("follow-up due", () => {
  it.each([
    ["2026-12-08", "applied", true],
    ["2026-12-01", "interviewing", true],
    ["2026-12-09", "applied", false],
    ["2026-12-01", "offer", false],
    ["2026-12-01", "closed", false],
    ["", "applied", false],
  ] as const)("%s / %s → %s", (date, status, due) => {
    expect(isFollowUpDue({ next_follow_up: date, status }, "2026-12-08")).toBe(due);
  });
});

describe("search and links", () => {
  it("matches company, role or location", () => {
    const j = { company: "Qualcomm", role: "XR Engineer", location: "Bengaluru" };
    expect(matchesQuery(j, "qual")).toBe(true);
    expect(matchesQuery(j, "xr")).toBe(true);
    expect(matchesQuery(j, "BENGAL")).toBe(true);
    expect(matchesQuery(j, "pune")).toBe(false);
  });
  it("only treats http(s) URLs as safe links", () => {
    expect(isSafeHttpUrl("https://a.com")).toBe(true);
    expect(isSafeHttpUrl("HTTP://a.com/x")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("www.a.com")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,hi")).toBe(false);
  });
});

describe("CSV export", () => {
  it.each(["=HYPERLINK(\"x\")", "+1", "-2+3", "@SUM(A1)", "\tx", " =1", "＝1"])("neutralises %j", (v) => {
    expect(csvCell(v).replace(/^"/, "").startsWith("'")).toBe(true);
  });
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
    expect(csvCell("plain")).toBe("plain");
  });
  it("writes a header and one row per job", () => {
    const csv = jobsToCsv([job({ company: "=evil()", status: "applied" })]);
    const [head, row] = csv.split("\r\n");
    expect(head.startsWith("Company,Role,Status")).toBe(true);
    expect(row.startsWith("'=evil(),,Applied")).toBe(true);
  });
});

describe("LocalStorageJobRepository", () => {
  let repo: LocalStorageJobRepository;
  beforeEach(() => {
    const mem = new Map<string, string>();
    repo = new LocalStorageJobRepository({
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, v),
    });
  });

  it("adds new jobs to the top of Saved", async () => {
    await repo.createMany([{ company: "Old" }]);
    await repo.createMany([{ company: "A" }, { company: "B" }]);
    const list = await repo.list();
    expect(list.map((j) => [j.company, j.position])).toEqual([
      ["A", 0],
      ["B", 1],
      ["Old", 2],
    ]);
  });

  it("moves between columns, stamps applied_on and reorders", async () => {
    const [a, b] = await repo.createMany([{ company: "A" }, { company: "B" }]);
    await repo.move(a.id, "applied", "end");
    const moved = await repo.move(b.id, "applied", { before: a.id });
    expect(moved.applied_on).toBe(todayLocal());
    const applied = (await repo.list()).filter((j) => j.status === "applied");
    expect(applied.map((j) => j.company)).toEqual(["B", "A"]);
  });

  it("restores a deleted job in its old slot", async () => {
    const [, b] = await repo.createMany([{ company: "A" }, { company: "B" }, { company: "C" }]);
    const removed = await repo.remove(b.id);
    await repo.restore(removed);
    expect((await repo.list()).map((j) => j.company)).toEqual(["A", "B", "C"]);
  });
});
