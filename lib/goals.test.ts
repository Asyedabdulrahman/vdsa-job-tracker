import { describe, expect, it } from "vitest";
import { addDays, celebration, countApplied, currentSprint, dailyTarget, goalProgress, streak } from "./goals";
import { applyPatch, countsAsApplication } from "./jobs";
import { EMPTY_FIELDS, type Job, type Status } from "./types";

const app = (applied_on: string, status: Status = "applied") => ({ applied_on, status });

describe("dates and sprints", () => {
  it("adds days across months and years", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("finds the current 30-day sprint", () => {
    expect(currentSprint("2026-12-01", "2026-12-01")).toEqual({ start: "2026-12-01", end: "2026-12-30", day: 1, daysLeft: 29 });
    expect(currentSprint("2026-12-01", "2026-12-30").day).toBe(30);
    // Day 31 starts a fresh sprint.
    expect(currentSprint("2026-12-01", "2026-12-31")).toMatchObject({ start: "2026-12-31", day: 1 });
    expect(currentSprint("2026-12-01", "2027-02-15").start).toBe("2027-01-30");
  });
  it("derives the daily target from the goal", () => {
    expect(dailyTarget(50)).toBe(2);
    expect(dailyTarget(25)).toBe(1);
    expect(dailyTarget(100)).toBe(4);
  });
});

describe("what counts as an application", () => {
  it("counts applied and later, including rejections, but not saved", () => {
    expect(countsAsApplication(app("2026-12-01", "closed"))).toBe(true);
    expect(countsAsApplication(app("2026-12-01", "saved"))).toBe(false);
    expect(countsAsApplication(app("", "closed"))).toBe(false);
  });
  it("stamps applied_on when jumping straight to Interviewing, not when closing a saved job", () => {
    const job: Job = { ...EMPTY_FIELDS, id: "1", company: "A", status: "saved", position: 0, created_at: "", updated_at: "", source_post_id: "", resume_doc_id: "" };
    expect(applyPatch(job, { status: "interviewing" }, "2026-12-09", "").applied_on).toBe("2026-12-09");
    expect(applyPatch(job, { status: "closed" }, "2026-12-09", "").applied_on).toBe("");
  });
  it("counts only within the window", () => {
    const jobs = [app("2026-11-30"), app("2026-12-01"), app("2026-12-09", "closed"), app("2026-12-05", "saved")];
    expect(countApplied(jobs, "2026-12-01", "2026-12-09")).toBe(2);
  });
});

describe("streak", () => {
  const T = "2026-12-09";
  it("counts consecutive days", () => {
    expect(streak([app("2026-12-09"), app("2026-12-08"), app("2026-12-07"), app("2026-12-07")], T)).toBe(3);
  });
  it("is still alive when today has no application yet", () => {
    expect(streak([app("2026-12-08"), app("2026-12-07")], T)).toBe(2);
  });
  it("forgives one missed day but not two in a row", () => {
    expect(streak([app("2026-12-09"), app("2026-12-07"), app("2026-12-06")], T)).toBe(3);
    expect(streak([app("2026-12-09"), app("2026-12-06")], T)).toBe(1);
  });
  it("is zero with nothing recent", () => {
    expect(streak([app("2026-12-01")], T)).toBe(0);
    expect(streak([], T)).toBe(0);
  });
});

describe("progress and messages", () => {
  it("summarises the sprint", () => {
    const p = goalProgress([app("2026-12-09"), app("2026-12-02"), app("2026-11-20")], 50, "2026-12-01", "2026-12-09");
    expect(p).toMatchObject({ done: 2, today: 1, dailyTarget: 2, sprint: { day: 9, daysLeft: 21 } });
  });
  it("celebrates milestones", () => {
    const base = { goal: 50, today: 1, dailyTarget: 2, streak: 1, sprint: currentSprint("2026-12-01", "2026-12-09") };
    expect(celebration({ ...base, done: 3 })).toBe("3 of 50 done · 47 to go.");
    expect(celebration({ ...base, done: 10 })).toMatch(/^10 applications/);
    expect(celebration({ ...base, done: 25 })).toBe("Halfway there: 25 of 50 done.");
    expect(celebration({ ...base, done: 50 })).toMatch(/^Goal reached/);
    expect(celebration({ ...base, done: 4, today: 2 })).toBe("Today's target done. 4 of 50 so far.");
  });
});
