"use client";

import { ClipboardPaste, Download, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { jobsToCsv, downloadCsv } from "@/lib/csv";
import { byPosition, matchesQuery } from "@/lib/jobs";
import type { NewJob, Placement } from "@/lib/store";
import { STATUSES, STATUS_LABEL, type Job, type Status } from "@/lib/types";
import { useJobs } from "@/lib/useJobs";
import { useToday } from "@/lib/useToday";
import { Board, StatusTabs } from "./Board";
import { EditSheet, type EditTarget } from "./EditSheet";
import { ImportSheet, SAMPLE_POSTS } from "./ImportSheet";
import { Button, Toast, cx, inputClass, type ToastData } from "./ui";

export function Tracker() {
  const store = useJobs();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Status>("saved");
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [importing, setImporting] = useState<{ text: string } | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const today = useToday();

  const notify = useCallback((message: string, action?: ToastData["action"]) => setToast({ id: Date.now(), message, action }), []);
  const dismissToast = useCallback(() => setToast(null), []);

  const columns = useMemo(() => {
    const cols = Object.fromEntries(STATUSES.map((s) => [s, [] as Job[]])) as Record<Status, Job[]>;
    for (const job of store.jobs) if (matchesQuery(job, query)) cols[job.status].push(job);
    for (const s of STATUSES) cols[s].sort(byPosition);
    return cols;
  }, [store.jobs, query]);
  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s, columns[s].length])) as Record<Status, number>, [columns]);

  // "/" focuses search on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { move: storeMove, createMany, update, remove, restore } = store;

  const move = useCallback(
    (job: Job, status: Status, placement: Placement) => {
      void storeMove(job.id, status, placement).then((moved) => {
        if (job.status !== status) {
          notify(`${job.company} → ${STATUS_LABEL[status]}${status === "applied" && !job.applied_on && moved.applied_on ? " · applied today" : ""}`);
        }
      });
    },
    [storeMove, notify],
  );

  const openJob = useCallback((job: Job) => setEditing({ mode: "edit", job }), []);

  const addJobs = async (items: NewJob[]) => {
    await createMany(items);
    setImporting(null);
    setTab("saved");
    setQuery("");
    notify(`Added ${items.length} ${items.length === 1 ? "job" : "jobs"} to Saved`);
  };

  const exportCsv = () => {
    const all = [...store.jobs].sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.position - b.position);
    downloadCsv(`vdsa-jobs-${today}.csv`, jobsToCsv(all));
    notify(`Exported ${all.length} ${all.length === 1 ? "job" : "jobs"}`);
  };

  const firstRun = store.ready && store.jobs.length === 0;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl supports-[backdrop-filter]:bg-bg/70">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:flex-row md:items-center md:gap-6 md:px-6 md:py-3.5">
          <div className="flex items-center gap-2.5">
            <Logo />
            <div className="mr-auto leading-tight">
              <h1 className="text-[15px] font-semibold tracking-tight">Job Tracker</h1>
              <p className="text-[11.5px] text-muted">VDSA community</p>
            </div>
            {/* Phone actions */}
            <div className="flex items-center gap-1 md:hidden">
              {!firstRun && (
                <Button variant="ghost" size="icon" onClick={exportCsv} aria-label="Export CSV" disabled={!store.jobs.length}>
                  <Download className="size-[18px]" />
                </Button>
              )}
              <Button variant="secondary" size="icon" onClick={() => setImporting({ text: "" })} aria-label="Paste job posts">
                <ClipboardPaste className="size-[18px]" />
              </Button>
              <Button variant="primary" size="icon" onClick={() => setEditing({ mode: "create", status: tab })} aria-label="New job">
                <Plus className="size-5" />
              </Button>
            </div>
          </div>

          {!firstRun && (
            <div className="relative md:w-full md:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search company, role or location"
                aria-label="Search jobs"
                className={cx(inputClass, "h-10 pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden")}
              />
              {query ? (
                <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-subtle hover:text-fg">
                  <X className="size-4" />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1.5 font-mono text-[11px] text-subtle md:block">/</kbd>
              )}
            </div>
          )}

          {/* Desktop actions */}
          <div className="ml-auto hidden items-center gap-2 md:flex">
            {!firstRun && (
              <Button variant="ghost" onClick={exportCsv} disabled={!store.jobs.length}>
                <Download className="size-4" />
                Export
              </Button>
            )}
            <Button onClick={() => setImporting({ text: "" })}>
              <ClipboardPaste className="size-4" />
              Paste posts
            </Button>
            <Button variant="primary" onClick={() => setEditing({ mode: "create", status: "saved" })}>
              <Plus className="size-4" />
              New job
            </Button>
          </div>

          {!firstRun && store.ready && <StatusTabs counts={counts} active={tab} onChange={setTab} />}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-4 py-4 md:px-6 md:py-6">
        {!store.ready ? (
          <BoardSkeleton />
        ) : firstRun ? (
          <Welcome
            onPaste={() => setImporting({ text: "" })}
            onSample={() => setImporting({ text: SAMPLE_POSTS })}
            onManual={() => setEditing({ mode: "create", status: "saved" })}
          />
        ) : (
          <>
            {query && (
              <p className="mb-3 text-[13px] text-muted">
                {STATUSES.reduce((n, s) => n + counts[s], 0)} {STATUSES.reduce((n, s) => n + counts[s], 0) === 1 ? "match" : "matches"} for “{query}”
              </p>
            )}
            <Board columns={columns} today={today} searching={!!query} activeTab={tab} onOpen={openJob} onMove={move} />
          </>
        )}
      </main>

      <ImportSheet open={!!importing} initialText={importing?.text} existing={store.jobs} onClose={() => setImporting(null)} onAdd={addJobs} />

      <EditSheet
        target={editing}
        onClose={() => setEditing(null)}
        onSave={async (draft, target) => {
          if (target.mode === "edit") {
            await update(target.job.id, draft);
            notify("Changes saved");
          } else {
            await createMany([draft]);
            setTab(draft.status);
            notify(`Added ${draft.company} to ${STATUS_LABEL[draft.status]}`);
          }
          setEditing(null);
        }}
        onDelete={async (job) => {
          const removed = await remove(job.id);
          setEditing(null);
          notify(`Deleted ${job.company}`, { label: "Undo", onClick: () => void restore(removed) });
        }}
      />

      <Toast toast={toast} onDismiss={dismissToast} raised={!!editing || !!importing} />
    </div>
  );
}

function Logo() {
  return (
    <div className="flex size-9 items-center justify-center rounded-[10px] bg-fg text-bg shadow-sm">
      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
        <rect x="3.5" y="4" width="4.5" height="16" rx="1.5" />
        <rect x="9.75" y="4" width="4.5" height="10" rx="1.5" />
        <rect x="16" y="4" width="4.5" height="6.5" rx="1.5" />
      </svg>
    </div>
  );
}

function Welcome({ onPaste, onSample, onManual }: { onPaste: () => void; onSample: () => void; onManual: () => void }) {
  return (
    <div className="flex flex-1 items-center justify-center py-8">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-6 grid w-fit grid-cols-5 gap-1.5" aria-hidden>
          {(["bg-zinc-400", "bg-sky-500", "bg-violet-500", "bg-emerald-500", "bg-rose-400"] as const).map((c, i) => (
            <div key={c} className="flex w-9 flex-col gap-1.5 rounded-lg bg-surface-2 p-1.5">
              {Array.from({ length: [3, 2, 2, 1, 1][i] }, (_, j) => (
                <div key={j} className="h-2.5 rounded-sm border border-line bg-surface">
                  <div className={cx("ml-1 mt-[3px] size-1 rounded-full", c)} />
                </div>
              ))}
            </div>
          ))}
        </div>
        <h2 className="text-2xl font-semibold tracking-tight">Track every application in one place</h2>
        <p className="mx-auto mt-2 max-w-sm text-[15px] leading-6 text-muted">
          Paste job posts from the group — or from anywhere — and we&apos;ll pull out the company, role, location and apply link.
        </p>
        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Button variant="primary" className="h-11 px-5" onClick={onPaste}>
            <ClipboardPaste className="size-4" />
            Paste job posts
          </Button>
          <Button className="h-11 px-5" onClick={onManual}>
            <Plus className="size-4" />
            Add manually
          </Button>
        </div>
        <button type="button" onClick={onSample} className="mt-4 text-[13px] font-medium text-muted underline decoration-line-strong underline-offset-4 hover:text-fg">
          Try it with a sample post
        </button>
        <p className="mt-10 text-xs text-subtle">Your data stays on this device.</p>
      </div>
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="flex gap-4" aria-hidden>
      {STATUSES.map((s, i) => (
        <div key={s} className={cx("flex-1 flex-col gap-2 md:flex md:rounded-2xl md:bg-surface-2/60 md:p-2", i === 0 ? "flex" : "hidden")}>
          <div className="mx-2 mb-1 mt-1.5 hidden h-4 w-24 animate-pulse rounded bg-line md:block" />
          {[0, 1].map((j) => (
            <div key={j} className="h-28 animate-pulse rounded-xl border border-line bg-surface" />
          ))}
        </div>
      ))}
    </div>
  );
}
