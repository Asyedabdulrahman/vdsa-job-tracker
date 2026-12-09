"use client";

import { ClipboardPaste, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { isFollowUpDue } from "@/lib/jobs";
import type { Job, Status } from "@/lib/types";
import { useApp } from "./AppShell";
import { FeedPanel } from "./Feed";
import { ApplyNext, GoalCard } from "./Goal";
import { SAMPLE_POSTS } from "./ImportSheet";
import { JobCard } from "./JobCard";
import { Button, cx } from "./ui";

const subscribeHour = (cb: () => void) => {
  const t = setInterval(cb, 60_000);
  return () => clearInterval(t);
};
function useGreeting(): string {
  return useSyncExternalStore(
    subscribeHour,
    () => {
      const h = new Date().getHours();
      return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
    },
    () => "Welcome back",
  );
}

export function HomeView() {
  const { jobs, today, progress, setGoal, posts, openJob, move, openImport, newJob } = useApp();
  const greeting = useGreeting();

  const dueJobs = useMemo(() => jobs.filter((j) => isFollowUpDue(j, today)), [jobs, today]);
  const saved = useMemo(() => jobs.filter((j) => j.status === "saved").sort((a, b) => a.created_at.localeCompare(b.created_at)), [jobs]);
  const recent = useMemo(() => {
    const due = new Set(dueJobs.map((j) => j.id));
    return jobs.filter((j) => !due.has(j.id)).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 4);
  }, [jobs, dueJobs]);
  const onStatusChange = useCallback((job: Job, s: Status) => move(job, s, "top"), [move]);
  const noop = useCallback(() => {}, []);

  const left = progress ? Math.max(0, progress.dailyTarget - progress.today) : 0;
  const summary =
    jobs.length === 0
      ? "Save a job from the feed, or paste one from the group."
      : [
          dueJobs.length > 0 && `${dueJobs.length} follow-up${dueJobs.length === 1 ? "" : "s"} due`,
          progress && (left > 0 ? `apply to ${left} more today to stay on track` : "today's target done"),
        ]
          .filter(Boolean)
          .join(" · ")
          .replace(/^./, (c) => c.toUpperCase()) + ".";

  const card = (job: Job) => (
    <JobCard key={job.id} job={job} today={today} dragging={false} onOpen={openJob} onStatusChange={onStatusChange} onDragStart={noop} onDragEnd={noop} />
  );

  return (
    <div className="px-4 pb-8 pt-4 md:px-6 md:pt-5">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{greeting}</h1>
        <p className="text-[13px] text-muted">{summary}</p>
      </header>

      <div className="mt-4 grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start xl:grid-cols-[320px_minmax(0,1fr)_300px]">
        {/* Job feed: left column on desktop, after the goal on phones. */}
        <div className="order-2 min-w-0 lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <ColumnTitle title="Job feed" count={posts.length} action={<Link href="/feed">See all</Link>} />
          <FeedPanel limit={3} className="lg:hidden" />
          <FeedPanel limit={8} className="hidden lg:flex" />
        </div>

        {/* Your progress and the next job to apply to. */}
        <div className="order-1 flex min-w-0 flex-col gap-3 lg:order-none lg:col-start-2 lg:row-start-1">
          <ColumnTitle title="Your progress" />
          {progress && <GoalCard progress={progress} onGoalChange={setGoal} />}
          {jobs.length === 0 ? (
            <div className="rounded-xl border border-line bg-surface p-4">
              <h2 className="text-[14px] font-semibold">Start your board</h2>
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
                <Button size="sm" variant="ghost" onClick={() => openImport(SAMPLE_POSTS)}>
                  Try a sample
                </Button>
              </div>
            </div>
          ) : (
            <ApplyNext saved={saved} today={today} onApplied={(job) => move(job, "applied", "top")} onOpen={openJob} />
          )}
        </div>

        {/* Follow-ups and recent changes: right column on wide screens. */}
        {(dueJobs.length > 0 || recent.length > 0) && (
          <div className="order-3 flex min-w-0 flex-col gap-6 lg:order-none lg:col-start-2 lg:row-start-2 xl:col-start-3 xl:row-span-2 xl:row-start-1">
            {dueJobs.length > 0 && (
              <div>
                <ColumnTitle title="Follow up today" count={dueJobs.length} />
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">{dueJobs.map(card)}</div>
              </div>
            )}
            {recent.length > 0 && (
              <div>
                <ColumnTitle title="Recently updated" action={<Link href="/board">Open board</Link>} />
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">{recent.map(card)}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ColumnTitle({ title, count, action, className }: { title: string; count?: number; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("mb-2.5 flex h-6 items-center gap-2", className)}>
      <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">{title}</h2>
      {count !== undefined && count > 0 && <span className="text-[12px] tabular-nums text-subtle">{count}</span>}
      {action && <span className="ml-auto text-[12.5px] font-medium text-muted hover:text-fg [&_a]:underline-offset-4 hover:[&_a]:underline">{action}</span>}
    </div>
  );
}
