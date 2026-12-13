"use client";

/**
 * Home on laptop screens (phones use the stacked Home in HomeView): one centred column with a hero
 * progress banner and tabs.
 */
import { ArrowRight, CalendarCheck, Check, ClipboardPaste, Flame, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { formatShortDate } from "@/lib/date";
import type { GoalProgress } from "@/lib/goals";
import { isFollowUpDue } from "@/lib/jobs";
import type { Job, Status } from "@/lib/types";
import { useApp } from "./AppShell";
import { FeedPanel } from "./Feed";
import { TopMatches } from "./ForYouView";
import { GoalPicker, GoalRing, SavedList } from "./Goal";
import { SAMPLE_POSTS } from "./ImportSheet";
import { JobCard } from "./JobCard";
import { Button, cx } from "./ui";

function useHomeData() {
  const app = useApp();
  const { jobs, today, posts, savedFromFeed, move } = app;
  const saved = useMemo(() => jobs.filter((j) => j.status === "saved").sort((a, b) => a.created_at.localeCompare(b.created_at)), [jobs]);
  const due = useMemo(() => jobs.filter((j) => isFollowUpDue(j, today)), [jobs, today]);
  const newCount = posts.filter((p) => !savedFromFeed.has(p.id)).length;
  const onStatusChange = useCallback((job: Job, s: Status) => move(job, s, "top"), [move]);
  return { ...app, saved, due, newCount, onStatusChange };
}

const noop = () => {};

function EmptySaved({ hasJobs }: { hasJobs: boolean }) {
  const { openImport, newJob } = useApp();
  return (
    <div className="rounded-xl border border-dashed border-line-strong/80 p-4">
      <h3 className="text-[14px] font-semibold">{hasJobs ? "Nothing saved to apply to" : "Start your board"}</h3>
      <p className="mt-1 text-[13px] leading-5 text-muted">
        Tap <span className="font-medium text-fg">Save</span> on a job in the feed, or paste a post from WhatsApp, LinkedIn or anywhere.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={() => openImport()}>
          <ClipboardPaste className="size-3.5" />
          Paste job posts
        </Button>
        <Button size="sm" onClick={() => newJob()}>
          <Plus className="size-3.5" />
          Add manually
        </Button>
        {!hasJobs && (
          <Button size="sm" variant="ghost" onClick={() => openImport(SAMPLE_POSTS)}>
            Try a sample
          </Button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Layout C: one focused column

type FocusTab = "foryou" | "new" | "saved" | "followups";

function Hero({ greeting, progress, onGoalChange }: { greeting: string; progress: GoalProgress; onGoalChange: (g: number) => void }) {
  const { done, goal, sprint, today, dailyTarget, streak } = progress;
  const left = Math.max(0, goal - done);
  const daysLeft = 30 - sprint.day;
  return (
    <section
      aria-label="Application goal"
      className="relative overflow-hidden rounded-3xl border border-line hero-surface p-7"
    >
      <div className="relative flex items-center gap-7">
        <GoalRing done={done} goal={goal} size={128} stroke={10}>
          <div className="text-center leading-none" role="img" aria-label={`${done} of ${goal} applications this sprint`}>
            <span className="text-[30px] font-semibold tracking-tight tabular-nums">{done}</span>
            <span className="text-[14px] font-medium text-muted">/{goal}</span>
          </div>
        </GoalRing>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-subtle">
            <span aria-hidden className="size-1.5 rounded-full bg-accent" />
            {greeting}
          </p>
          <h1 className="mt-2 text-[32px] font-medium leading-[1.1] tracking-[-0.03em]">
            {left === 0 ? (
              <>
                Goal reached. <em className="font-serif font-normal tracking-normal">Well done.</em>
              </>
            ) : (
              <>
                {left} applications <em className="font-serif font-normal tracking-normal">to go.</em>
              </>
            )}
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Day {sprint.day} of 30 · {daysLeft} days left · ends {formatShortDate(sprint.end)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span
              className={cx(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium",
                today >= dailyTarget ? "bg-emerald-50 text-emerald-700" : "bg-panel text-fg ring-1 ring-line",
              )}
            >
              {today >= dailyTarget && <Check className="size-3.5" />}
              Today {today}/{dailyTarget}
            </span>
            <span
              className={cx(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium",
                streak > 0 ? "bg-orange-50 text-orange-700" : "bg-panel text-muted ring-1 ring-line",
              )}
            >
              <Flame className="size-3.5" />
              {streak > 0 ? `${streak}-day streak` : "Start a streak"}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 self-start">
          <span className="text-[11px] text-subtle">Goal / 30 days</span>
          <GoalPicker goal={goal} onChange={onGoalChange} />
        </div>
      </div>
    </section>
  );
}

export function HomeFocus({ greeting }: { greeting: string }) {
  const { jobs, today, progress, setGoal, saved, due, newCount, move, openJob, onStatusChange } = useHomeData();
  const { matches, savedFromFeed } = useApp();
  const [tab, setTab] = useState<FocusTab>("foryou");
  const strong = useMemo(() => [...matches].filter(([id, m]) => m.score >= 60 && !savedFromFeed.has(id)).length, [matches, savedFromFeed]);
  const tabs: { id: FocusTab; label: string; count: number }[] = [
    { id: "foryou", label: "For you", count: strong },
    { id: "new", label: "New jobs", count: newCount },
    { id: "saved", label: "Saved · apply next", count: saved.length },
    { id: "followups", label: "Follow-ups", count: due.length },
  ];

  return (
    <div className="mx-auto w-full max-w-[880px] px-6 pb-10 pt-8">
      {progress && <Hero greeting={greeting} progress={progress} onGoalChange={setGoal} />}

      <div className="mt-8 flex items-center justify-between border-b border-line">
        <div role="tablist" aria-label="Home sections" className="-mb-px flex gap-5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cx(
                "flex h-10 items-center gap-1.5 border-b-2 text-[13.5px] font-medium transition-colors",
                tab === t.id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg",
              )}
            >
              {t.label}
              <span
                className={cx(
                  "rounded-full px-1.5 text-[11px] tabular-nums",
                  tab === t.id ? "bg-select text-select-fg" : "bg-surface-2 text-subtle",
                )}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>
        {(tab === "new" || tab === "foryou") && (
          <Link href={tab === "foryou" ? "/for-you" : "/feed"} className="flex items-center gap-1 text-[12.5px] font-medium text-muted hover:text-fg">
            {tab === "foryou" ? "All matches" : "All posts"} <ArrowRight className="size-3.5" />
          </Link>
        )}
      </div>

      <div role="tabpanel" className="mt-4">
        {tab === "foryou" && <TopMatches grid />}
        {tab === "new" && <FeedPanel hideSaved grid />}
        {tab === "saved" &&
          (saved.length > 0 ? (
            <SavedList saved={saved} today={today} onApplied={(job) => move(job, "applied", "top")} onOpen={openJob} />
          ) : (
            <EmptySaved hasJobs={jobs.length > 0} />
          ))}
        {tab === "followups" &&
          (due.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {due.map((job) => (
                <JobCard key={job.id} job={job} today={today} dragging={false} onOpen={openJob} onStatusChange={onStatusChange} onDragStart={noop} onDragEnd={noop} />
              ))}
            </div>
          ) : (
            <p className="flex items-center gap-2 rounded-xl border border-dashed border-line-strong/80 px-4 py-6 text-[13px] text-muted">
              <CalendarCheck className="size-4 text-subtle" />
              No follow-ups due today. Jobs with a follow-up date show up here on that day.
            </p>
          ))}
      </div>
    </div>
  );
}
