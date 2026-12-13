"use client";

import { ClipboardPaste, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { isFollowUpDue } from "@/lib/jobs";
import type { Job, Status } from "@/lib/types";
import { useApp } from "./AppShell";
import { FeedPanel } from "./Feed";
import { GoalCard, SavedList } from "./Goal";
import { HomeFocus } from "./HomeLayouts";
import { TopMatches } from "./ForYouView";
import { useWide } from "@/lib/layout";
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
  const { jobs, today, progress, setGoal, posts, savedFromFeed, openJob, move, openImport, newJob } = useApp();
  const newCount = posts.filter((p) => !savedFromFeed.has(p.id)).length;
  const greeting = useGreeting();

  const dueJobs = useMemo(() => jobs.filter((j) => isFollowUpDue(j, today)), [jobs, today]);
  const saved = useMemo(() => jobs.filter((j) => j.status === "saved").sort((a, b) => a.created_at.localeCompare(b.created_at)), [jobs]);
  const onStatusChange = useCallback((job: Job, s: Status) => move(job, s, "top"), [move]);
  const noop = useCallback(() => {}, []);
  const wide = useWide();
  if (wide) return <HomeFocus greeting={greeting} />;

  return (
    // Desktop: two columns that scroll on their own, inside the panel. Phone: one stacked page.
    <div className="flex flex-col gap-6 px-4 pb-8 pt-4 md:px-6 md:pt-5 lg:h-[calc(100dvh-var(--chrome))] lg:flex-row lg:gap-0 lg:p-0">
      {/* Left: every job the VDSA team posted, top to bottom. */}
      <section className="order-2 min-w-0 lg:order-none lg:flex lg:w-[400px] lg:shrink-0 lg:flex-col lg:border-r lg:border-line xl:w-[440px]">
        <div className="lg:px-6 lg:pt-5">
          <ColumnTitle title="New jobs" count={newCount} action={<Link href="/feed">All posts</Link>} />
        </div>
        <div className="scroll-thin min-h-0 flex-1 lg:overflow-y-auto lg:px-6 lg:pb-6">
          <FeedPanel hideSaved limit={4} className="lg:hidden" />
          <FeedPanel hideSaved className="hidden lg:flex" />
        </div>
      </section>

      {/* Right: greeting, then progress, then what to do next — one column of rows. */}
      <section className="scroll-thin order-1 flex min-w-0 flex-1 flex-col gap-4 lg:order-none lg:overflow-y-auto lg:px-8 lg:py-5">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{greeting}</h1>

        <div>
          <ColumnTitle title="Your progress" />
          {progress && <GoalCard progress={progress} onGoalChange={setGoal} />}
        </div>

        <div>
          <ColumnTitle title="For you" action={<Link href="/for-you">All matches</Link>} />
          <TopMatches limit={3} />
        </div>

        <div>
          <ColumnTitle title="Saved · apply next" count={saved.length} />
          {saved.length > 0 ? (
            <SavedList saved={saved} today={today} onApplied={(job) => move(job, "applied", "top")} onOpen={openJob} />
          ) : (
            <div className="rounded-xl border border-line bg-surface p-4">
              <h2 className="text-[14px] font-semibold">{jobs.length === 0 ? "Start your board" : "Nothing saved to apply to"}</h2>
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
                {jobs.length === 0 && (
                  <Button size="sm" variant="ghost" onClick={() => openImport(SAMPLE_POSTS)}>
                    Try a sample
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        {dueJobs.length > 0 && (
          <div>
            <ColumnTitle title="Follow up today" count={dueJobs.length} />
            <div className="flex flex-col gap-2">
              {dueJobs.map((job) => (
                <JobCard key={job.id} job={job} today={today} dragging={false} onOpen={openJob} onStatusChange={onStatusChange} onDragStart={noop} onDragEnd={noop} />
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function ColumnTitle({ title, count, action, className }: { title: string; count?: number; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("mb-2 flex h-6 items-center gap-2", className)}>
      <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-subtle">{title}</h2>
      {count !== undefined && count > 0 && <span className="font-mono text-[11px] tabular-nums text-subtle">{count}</span>}
      {action && <span className="ml-auto text-[12.5px] font-medium text-muted hover:text-fg [&_a]:underline-offset-4 hover:[&_a]:underline">{action}</span>}
    </div>
  );
}
