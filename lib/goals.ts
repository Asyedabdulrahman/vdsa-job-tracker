/**
 * Application goal: N applications per 30-day sprint, a daily target, and a streak.
 * Pure functions over local `YYYY-MM-DD` dates so they are easy to test.
 */
import { countsAsApplication } from "./jobs";
import type { Job } from "./types";

export const SPRINT_DAYS = 30;
export const GOAL_OPTIONS = [25, 50, 100] as const;
export const DEFAULT_GOAL = 50;

function toUtc(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

export interface Sprint {
  start: string;
  /** Last day of the sprint (inclusive). */
  end: string;
  /** 1-based day number within the sprint. */
  day: number;
  daysLeft: number;
}

/** The sprint that contains `today`. Sprints run back to back from the first start date. */
export function currentSprint(firstStart: string, today: string): Sprint {
  const elapsed = Math.max(0, daysBetween(firstStart, today));
  const start = addDays(firstStart, Math.floor(elapsed / SPRINT_DAYS) * SPRINT_DAYS);
  const end = addDays(start, SPRINT_DAYS - 1);
  const day = daysBetween(start, today) + 1;
  return { start, end, day, daysLeft: SPRINT_DAYS - day };
}

type Countable = Pick<Job, "status" | "applied_on">;

export function countApplied(jobs: Countable[], from: string, to: string): number {
  return jobs.filter((j) => countsAsApplication(j) && j.applied_on >= from && j.applied_on <= to).length;
}

/** Applications per day needed to reach the goal over a sprint, rounded up (50 → 2). */
export function dailyTarget(goal: number): number {
  return Math.max(1, Math.ceil(goal / SPRINT_DAYS));
}

/**
 * Days with at least one application, counted back from today. One missed day in a row is
 * forgiven (a free skip); two missed days in a row end the streak. Today not having an
 * application yet doesn't break it.
 */
export function streak(jobs: Countable[], today: string): number {
  const days = new Set(jobs.filter(countsAsApplication).map((j) => j.applied_on));
  let count = 0;
  let misses = 0;
  let day = days.has(today) ? today : addDays(today, -1);
  for (let i = 0; i < 400; i++) {
    if (days.has(day)) {
      count++;
      misses = 0;
    } else if (++misses > 1) {
      break;
    }
    day = addDays(day, -1);
  }
  return count;
}

export interface GoalProgress {
  goal: number;
  sprint: Sprint;
  done: number;
  today: number;
  dailyTarget: number;
  streak: number;
}

export function goalProgress(jobs: Countable[], goal: number, firstStart: string, today: string): GoalProgress {
  const sprint = currentSprint(firstStart, today);
  return {
    goal,
    sprint,
    done: countApplied(jobs, sprint.start, today),
    today: countApplied(jobs, today, today),
    dailyTarget: dailyTarget(goal),
    streak: streak(jobs, today),
  };
}

/** The message shown right after a new application is logged. */
/** The second line of the "Applied to …" message: where that leaves the member. */
export function celebration(p: GoalProgress): string {
  const { done, goal } = p;
  const left = goal - done;
  if (done === goal) return `Goal reached — all ${goal} applications done. Well done!`;
  if (done > goal) return `${done} applications — past your goal of ${goal}.`;
  if (done === Math.ceil(goal / 2)) return `Halfway there: ${done} of ${goal} done.`;
  if (done === 10) return `10 applications in — great momentum. ${left} to go.`;
  if (p.today === p.dailyTarget) return `Today's target done. ${done} of ${goal} so far.`;
  return `${done} of ${goal} done · ${left} to go.`;
}

export const REJECTION_NOTE = "It still counts toward your goal. On to the next one.";
