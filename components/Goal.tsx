"use client";

import { ArrowUpRight, Check, Flame } from "lucide-react";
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
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={reached ? "#059669" : "var(--accent)"}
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

/** Home: the 30-day goal, today's target and the streak, in one compact strip. */
export function GoalCard({ progress, onGoalChange }: { progress: GoalProgress; onGoalChange: (goal: number) => void }) {
  const { done, goal, sprint, today, dailyTarget, streak } = progress;
  const todayDone = today >= dailyTarget;
  return (
    <section aria-label="Application goal" className="@container rounded-xl border border-line bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
      <div className="flex items-center gap-3.5">
        <GoalRing done={done} goal={goal} size={64} stroke={6}>
          <div className="text-center leading-none" role="img" aria-label={`${done} of ${goal} applications this sprint`}>
            <span className="text-[17px] font-semibold tracking-tight tabular-nums">{done}</span>
            <span className="text-[11px] font-medium text-muted">/{goal}</span>
          </div>
        </GoalRing>

        <div className="min-w-0 flex-1">
          <h2 className="text-[14px] font-semibold tracking-tight">{done >= goal ? "Goal reached" : `${goal - done} applications to go`}</h2>
          <p className="text-[12px] text-muted">
            Day {sprint.day} of 30 · ends {formatShortDate(sprint.end)}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className={cx("inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11.5px] font-medium", todayDone ? "bg-emerald-50 text-emerald-700" : "bg-surface-2 text-fg")}>
              {todayDone && <Check className="size-3" />}
              Today {today}/{dailyTarget}
            </span>
            <span className={cx("inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11.5px] font-medium", streak > 0 ? "bg-orange-50 text-orange-700" : "bg-surface-2 text-muted")}>
              <Flame className="size-3" />
              {streak > 0 ? `${streak}-day streak` : "Start a streak"}
            </span>
          </div>
        </div>

        <div className="hidden shrink-0 flex-col items-end gap-1 self-start @lg:flex">
          <span className="text-[11px] text-subtle">Goal / 30 days</span>
          <GoalPicker goal={goal} onChange={onGoalChange} />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 @lg:hidden">
        <span className="text-[12px] text-muted">Goal per 30 days</span>
        <GoalPicker goal={goal} onChange={onGoalChange} />
      </div>
    </section>
  );
}

export function GoalPicker({ goal, onChange }: { goal: number; onChange: (g: number) => void }) {
  return (
    <div className="inline-flex gap-0.5 rounded-lg border border-line bg-surface-2/60 p-0.5" role="group" aria-label="Goal per 30 days">
      {GOAL_OPTIONS.map((g) => (
        <button
          key={g}
          type="button"
          aria-pressed={g === goal}
          onClick={() => onChange(g)}
          className={cx("h-6 rounded-md px-2.5 text-[12px] font-medium tabular-nums transition-colors", g === goal ? "bg-primary text-primary-fg shadow-sm" : "text-muted hover:text-fg")}
        >
          {g}
        </button>
      ))}
    </div>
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

/** Home: every saved job, oldest first, so the next one to apply to is always at the top. */
export function SavedList({ saved, today, onApplied, onOpen }: { saved: Job[]; today: string; onApplied: (job: Job) => void; onOpen: (job: Job) => void }) {
  if (saved.length === 0) return null;
  return (
    <ul aria-label="Saved jobs to apply to" className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
      {saved.map((job) => {
        const age = today ? Math.max(0, daysBetween(job.created_at.slice(0, 10), today)) : 0;
        const meta = [job.location, age === 0 ? "Saved today" : `Saved ${age} day${age === 1 ? "" : "s"} ago`].filter(Boolean).join(" · ");
        return (
          <li key={job.id}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpen(job)}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onOpen(job);
                }
              }}
              aria-label={`Open ${job.company}${job.role ? `, ${job.role}` : ""}`}
              className="group flex cursor-pointer items-center gap-3 px-3.5 py-2.5 outline-none transition-colors hover:bg-surface-2/70 focus-visible:bg-surface-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold leading-5">
                  {job.company}
                  {job.role && <span className="hidden font-normal text-fg/75 sm:inline"> · {job.role}</span>}
                </p>
                {job.role && <p className="truncate text-[13px] leading-5 text-fg/75 sm:hidden">{job.role}</p>}
                <p className="mt-0.5 truncate text-[12px] text-muted">
                  {meta}
                  {age >= 5 && <span className="text-amber-700"> · may close soon</span>}
                </p>
              </div>
              {isSafeHttpUrl(job.apply_link) && (
                <a
                  href={job.apply_link}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Open apply link for ${job.company}`}
                  title="Open apply link"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-subtle transition-colors hover:bg-surface hover:text-fg"
                >
                  <ArrowUpRight className="size-4" />
                </a>
              )}
              <Button
                size="sm"
                variant="primary"
                className="shrink-0"
                onClick={(e) => {
                  e.stopPropagation();
                  onApplied(job);
                }}
              >
                <Check className="size-3.5" />I applied
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
