"use client";

/**
 * Per-member goal settings. Like jobs, they live in localStorage for Phase 1; a backend can
 * replace `read`/`write` later without touching components.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { DEFAULT_GOAL } from "./goals";

export interface GoalSettings {
  goal: number;
  /** First day of the first 30-day sprint; later sprints follow back to back. */
  sprintStart: string;
}

const KEY = "vdsa-job-tracker:settings:v1";
const listeners = new Set<() => void>();

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): GoalSettings | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<GoalSettings>;
    if (typeof v.goal === "number" && typeof v.sprintStart === "string") return { goal: v.goal, sprintStart: v.sprintStart };
  } catch {
    /* fall through */
  }
  return null;
}

function write(next: GoalSettings) {
  window.localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Goal settings; the first sprint starts the first day the member opens the app. */
export function useGoalSettings(today: string) {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const stored = parse(raw);

  useEffect(() => {
    if (today && !parse(readRaw())) write({ goal: DEFAULT_GOAL, sprintStart: today });
  }, [today]);

  const settings: GoalSettings | null = stored ?? (today ? { goal: DEFAULT_GOAL, sprintStart: today } : null);

  const setGoal = useCallback(
    (goal: number) => {
      const current = parse(readRaw());
      write({ goal, sprintStart: current?.sprintStart ?? today });
    },
    [today],
  );

  return { settings, setGoal };
}
