"use client";

import { ArrowUpRight, Check, Flame } from "lucide-react";
import { useState } from "react";
import { formatShortDate } from "@/lib/date";
import { daysBetween, GOAL_OPTIONS, type GoalProgress } from "@/lib/goals";
import { isSafeHttpUrl } from "@/lib/jobs";
import type { Job } from "@/lib/types";
import { Button, cx } from "./ui";

export function GoalRing({ done, goal, size = 112, stroke = 9, children }: { done: number; goal: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, goal > 0 ? done / goal : 0);
  const reached = done >= goal;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={reached ? "#059669" : "var(--fg)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: "stroke-dashoffset 700ms cubic-bezier(0.2, 0.8, 0.2, 1), stroke 300ms" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

/** Home: the 30-day goal, today's target and the streak. */
export function GoalCard({ progress, onGoalChange }: { progress: GoalProgress; onGoalChange: (goal: number) => void }) {
  const { done, goal, sprint, today, dailyTarget, streak } = progress;
  const todayDone = today >= dailyTarget;
  return (
    <section aria-label="Application goal" className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
      <div className="flex items-center gap-4 sm:gap-6">
        <GoalRing done={done} goal={goal} size={104}>
          <div className="text-center leading-none" role="img" aria-label={`${done} of ${goal} applications this sprint`}>
            <span className="text-[28px] font-semibold tracking-tight tabular-nums">{done}</span>
            <span className="text-[14px] font-medium text-muted">/{goal}</span>
          </div>
        </GoalRing>

        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight">{done >= goal ? "Goal reached" : `${goal - done} applications to go`}</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            Day {sprint.day} of 30 · ends {formatShortDate(sprint.end)}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className={cx("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium", todayDone ? "bg-emerald-50 text-emerald-700" : "bg-surface-2 text-fg")}>
              {todayDone && <Check className="size-3.5" />}
              Today {today}/{dailyTarget}
            </span>
            <span className={cx("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium", streak > 0 ? "bg-orange-50 text-orange-700" : "bg-surface-2 text-muted")}>
              <Flame className="size-3.5" />
              {streak > 0 ? `${streak}-day streak` : "Start a streak"}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
        <span className="text-[12.5px] text-muted">Goal per 30 days</span>
        <div className="inline-flex gap-0.5 rounded-lg border border-line bg-surface-2/60 p-0.5" role="group" aria-label="Goal per 30 days">
          {GOAL_OPTIONS.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={g === goal}
              onClick={() => onGoalChange(g)}
              className={cx("h-7 rounded-md px-3 text-[12.5px] font-medium tabular-nums transition-colors", g === goal ? "bg-accent text-accent-fg shadow-sm" : "text-muted hover:text-fg")}
            >
              {g}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Board header: a compact version of the ring. */
export function GoalChip({ progress }: { progress: GoalProgress }) {
  return (
    <div className="flex items-center gap-2 text-[13px] text-muted" title="Applications this 30-day sprint">
      <GoalRing done={progress.done} goal={progress.goal} size={26} stroke={4} />
      <span>
        <span className="font-semibold text-fg tabular-nums">
          {progress.done}/{progress.goal}
        </span>{" "}
        this sprint
      </span>
    </div>
  );
}

/** Home: the oldest saved job, with one-tap actions, so there's no "which one?" decision. */
export function ApplyNext({ saved, today, onApplied, onOpen }: { saved: Job[]; today: string; onApplied: (job: Job) => void; onOpen: (job: Job) => void }) {
  const [skip, setSkip] = useState(0);
  if (saved.length === 0) return null;
  const job = saved[skip % saved.length];
  const age = today ? Math.max(0, daysBetween(job.created_at.slice(0, 10), today)) : 0;
  const ageText = age === 0 ? "Saved today" : `Saved ${age} day${age === 1 ? "" : "s"} ago`;

  return (
    <section aria-label="Apply next" className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[13px] font-medium text-muted">Apply next</h2>
        <span className="text-[12px] text-subtle tabular-nums">
          {(skip % saved.length) + 1} of {saved.length} saved
        </span>
      </div>
      <button type="button" onClick={() => onOpen(job)} className="mt-2 block w-full text-left">
        <p className="text-[17px] font-semibold tracking-tight">{job.company}</p>
        {job.role && <p className="mt-0.5 text-[14px] leading-5 text-fg/80">{job.role}</p>}
      </button>
      <p className="mt-2 text-[12.5px] text-muted">
        {ageText}
        {age >= 5 && <span className="text-amber-700"> · openings often close in 2–3 weeks</span>}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {isSafeHttpUrl(job.apply_link) && (
          <a
            href={job.apply_link}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-3.5 text-sm font-medium hover:bg-surface-2"
          >
            Open link
            <ArrowUpRight className="size-4" />
          </a>
        )}
        <Button variant="primary" onClick={() => onApplied(job)}>
          <Check className="size-4" />I applied
        </Button>
        {saved.length > 1 && (
          <Button variant="ghost" onClick={() => setSkip((s) => s + 1)}>
            Skip
          </Button>
        )}
      </div>
    </section>
  );
}
