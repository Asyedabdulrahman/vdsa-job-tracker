"use client";

import { Newspaper, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { byPosition, matchesQuery } from "@/lib/jobs";
import type { Placement } from "@/lib/store";
import { STATUSES, type Job, type Status } from "@/lib/types";
import { useApp } from "./AppShell";
import { Board, StatusTabs } from "./Board";
import { FeedPanel } from "./Feed";
import { GoalChip } from "./Goal";
import { ColumnTitle } from "./HomeView";
import { Button, cx, inputClass } from "./ui";

export function BoardView() {
  const { jobs, today, progress, posts, savedFromFeed, query, setQuery, tab, setTab, searchRef, openJob, newJob, move, savePost } = useApp();
  const newCount = posts.filter((p) => !savedFromFeed.has(p.id)).length;
  const [showFeed, setShowFeed] = useState(true);

  // "/" from another page lands here with ?focus=search.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("focus") !== "search") return;
    url.searchParams.delete("focus");
    window.history.replaceState(window.history.state, "", url);
    searchRef.current?.focus();
  }, [searchRef]);

  const columns = useMemo(() => {
    const cols = Object.fromEntries(STATUSES.map((s) => [s, [] as Job[]])) as Record<Status, Job[]>;
    for (const job of jobs) if (matchesQuery(job, query)) cols[job.status].push(job);
    for (const s of STATUSES) cols[s].sort(byPosition);
    return cols;
  }, [jobs, query]);
  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s, columns[s].length])) as Record<Status, number>, [columns]);
  const matches = STATUSES.reduce((n, s) => n + counts[s], 0);

  const onDropPost = useCallback(
    (postId: string, status: Status, placement: Placement) => {
      const post = posts.find((p) => p.id === postId);
      if (post) savePost(post, status, placement);
    },
    [posts, savePost],
  );

  return (
    <section className="flex flex-1 flex-col px-4 pt-4 md:h-[calc(100dvh-var(--chrome))] md:flex-none md:px-6 md:pb-5 md:pt-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-4">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">My board</h1>
          {progress && <GoalChip progress={progress} />}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, role, location"
            aria-label="Search your jobs"
            className={cx(inputClass, "h-8 bg-surface-2/60 pl-8 pr-8 text-[13px] sm:text-[13px] [&::-webkit-search-cancel-button]:hidden")}
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-subtle hover:text-fg">
              <X className="size-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1.5 font-mono text-[10px] text-subtle md:block">/</kbd>
          )}
        </div>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <div className="hidden lg:block">
            <Button size="sm" variant={showFeed ? "secondary" : "ghost"} aria-pressed={showFeed} onClick={() => setShowFeed((v) => !v)}>
              <Newspaper className="size-3.5" />
              {showFeed ? "Hide job feed" : "Show job feed"}
            </Button>
          </div>
          <Button size="sm" variant="primary" onClick={() => newJob()}>
            <Plus className="size-3.5" />
            New job
          </Button>
        </div>
      </div>

      <div className="mt-4 md:hidden">
        <StatusTabs counts={counts} active={tab} onChange={setTab} />
      </div>

      {query && (
        <p className="mt-3 text-[13px] text-muted">
          {matches} {matches === 1 ? "match" : "matches"} for “{query}”
        </p>
      )}

      <div className="mt-4 flex min-h-0 flex-1 gap-3">
        {showFeed && (
          <aside className="scroll-thin hidden w-[272px] shrink-0 overflow-y-auto overflow-x-hidden rounded-xl border border-line bg-surface-2/40 p-2.5 lg:block">
            <ColumnTitle title="New jobs" count={newCount} className="px-0.5" />
            <FeedPanel draggable hideSaved hint="Jobs you haven't added yet. Drag one onto a column, or tap Save." />
          </aside>
        )}
        <div className="min-h-0 min-w-0 flex-1">
          <Board columns={columns} today={today} searching={!!query} activeTab={tab} onOpen={openJob} onMove={move} onDropPost={onDropPost} />
        </div>
      </div>
    </section>
  );
}
