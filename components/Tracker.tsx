"use client";

import { ClipboardPaste, Download, Home as HomeIcon, Kanban, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { downloadCsv, jobsToCsv } from "@/lib/csv";
import { byPosition, isFollowUpDue, matchesQuery } from "@/lib/jobs";
import type { NewJob, Placement } from "@/lib/store";
import { STATUSES, STATUS_LABEL, type Job, type Status } from "@/lib/types";
import { useJobs } from "@/lib/useJobs";
import { useToday } from "@/lib/useToday";
import { Board, StatusTabs } from "./Board";
import { EditSheet, type EditTarget } from "./EditSheet";
import { ImportSheet, SAMPLE_POSTS } from "./ImportSheet";
import { JobCard } from "./JobCard";
import { Button, StatusDot, Toast, cx, inputClass, type ToastData } from "./ui";

type View = "home" | "board";

export function Tracker() {
  const store = useJobs();
  const [view, setView] = useState<View>("home");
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

  const newJob = useCallback((status: Status = "saved") => setEditing({ mode: "create", status }), []);
  const openImport = useCallback((text = "") => setImporting({ text }), []);

  // Shortcuts, like the reference app: N = new job, / = search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "/") {
        e.preventDefault();
        setView("board");
        requestAnimationFrame(() => searchRef.current?.focus());
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        newJob();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newJob]);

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
    setView("board");
    notify(`Added ${items.length} ${items.length === 1 ? "job" : "jobs"} to Saved`);
  };

  const exportCsv = () => {
    const all = [...store.jobs].sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.position - b.position);
    downloadCsv(`vdsa-jobs-${today}.csv`, jobsToCsv(all));
    notify(`Exported ${all.length} ${all.length === 1 ? "job" : "jobs"}`);
  };

  const goToColumn = (s: Status) => {
    setTab(s);
    setView("board");
  };

  const hasJobs = store.jobs.length > 0;
  const dueJobs = useMemo(() => store.jobs.filter((j) => isFollowUpDue(j, today)), [store.jobs, today]);

  return (
    <div className="flex min-h-dvh bg-bg">
      {/* Desktop side menu */}
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col px-3 py-4 md:flex">
        <Brand />
        <button
          type="button"
          onClick={() => newJob()}
          className="mt-5 flex h-9 items-center gap-2 rounded-lg border border-line bg-panel px-2.5 shadow-sm text-[13px] font-medium text-fg transition-colors hover:border-line-strong"
        >
          <Plus className="size-4" />
          New job
          <kbd className="ml-auto rounded border border-line bg-surface px-1.5 font-mono text-[10px] text-muted">N</kbd>
        </button>

        <nav className="mt-4 flex flex-col gap-0.5" aria-label="Main">
          <NavItem icon={<HomeIcon className="size-4" />} label="Home" active={view === "home"} onClick={() => setView("home")} />
          <NavItem icon={<Kanban className="size-4" />} label="Board" active={view === "board"} onClick={() => setView("board")} count={store.jobs.length || undefined} />
        </nav>
        <div className="my-3 h-px bg-line" />
        <nav className="flex flex-col gap-0.5" aria-label="Actions">
          <NavItem icon={<ClipboardPaste className="size-4" />} label="Paste job posts" onClick={() => openImport()} />
          <NavItem icon={<Download className="size-4" />} label="Export CSV" onClick={exportCsv} disabled={!hasJobs} />
        </nav>
        <p className="mt-auto px-2.5 text-[11.5px] leading-5 text-subtle">Your jobs are saved on this device.</p>
      </aside>

      {/* Main raised panel */}
      <main className="min-w-0 flex-1 md:py-2 md:pr-2">
        <div className="panel-glow flex min-h-dvh flex-col pb-24 md:min-h-[calc(100dvh-1rem)] md:rounded-2xl md:border md:border-line md:pb-0">
          {/* Phone top bar */}
          <div className="flex items-center justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))] md:hidden">
            <Brand />
            {hasJobs && (
              <button type="button" onClick={exportCsv} aria-label="Export CSV" className="-mr-2 rounded-lg p-2 text-muted hover:text-fg">
                <Download className="size-[18px]" />
              </button>
            )}
          </div>

          {!store.ready ? (
            <div className="px-5 pt-10 md:px-10" aria-hidden>
              <div className="h-10 w-48 animate-pulse rounded bg-surface-2" />
            </div>
          ) : view === "home" ? (
            <HomeView
              jobs={store.jobs}
              dueJobs={dueJobs}
              counts={counts}
              today={today}
              onOpen={openJob}
              onMove={move}
              onPaste={() => openImport()}
              onSample={() => openImport(SAMPLE_POSTS)}
              onNew={() => newJob()}
              onColumn={goToColumn}
            />
          ) : (
            <section className="flex flex-1 flex-col px-5 pt-6 md:px-10 md:pt-9">
              <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
                <h1 className="text-[32px] font-semibold leading-none tracking-[-0.03em]">Board</h1>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                  <input
                    ref={searchRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search company, role, location"
                    aria-label="Search jobs"
                    className={cx(inputClass, "h-9 bg-surface-2/60 pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden")}
                  />
                  {query ? (
                    <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-subtle hover:text-fg">
                      <X className="size-4" />
                    </button>
                  ) : (
                    <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1.5 font-mono text-[10px] text-subtle md:block">/</kbd>
                  )}
                </div>
                <div className="ml-auto hidden md:block">
                  <Button size="sm" variant="primary" onClick={() => newJob()}>
                    <Plus className="size-3.5" />
                    New job
                  </Button>
                </div>
              </div>

              <div className="mt-5 md:hidden">
                <StatusTabs counts={counts} active={tab} onChange={setTab} />
              </div>

              {query && (
                <p className="mt-4 text-[13px] text-muted">
                  {STATUSES.reduce((n, s) => n + counts[s], 0)} {STATUSES.reduce((n, s) => n + counts[s], 0) === 1 ? "match" : "matches"} for “{query}”
                </p>
              )}
              <div className="mt-5 flex-1 md:mt-7">
                <Board columns={columns} today={today} searching={!!query} activeTab={tab} onOpen={openJob} onMove={move} />
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Phone bottom bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto flex h-16 max-w-md items-center justify-around px-4">
          <TabButton icon={<HomeIcon className="size-5" />} label="Home" active={view === "home"} onClick={() => setView("home")} />
          <TabButton icon={<Kanban className="size-5" />} label="Board" active={view === "board"} onClick={() => setView("board")} />
          <button
            type="button"
            onClick={() => newJob(view === "board" ? tab : "saved")}
            aria-label="New job"
            className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-fg shadow-lg shadow-black/20 active:scale-95"
          >
            <Plus className="size-5" />
          </button>
          <TabButton icon={<ClipboardPaste className="size-5" />} label="Paste" onClick={() => openImport()} />
        </div>
      </nav>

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
            setView("board");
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

      <Toast toast={toast} onDismiss={dismissToast} raised />
    </div>
  );
}

// ---------------------------------------------------------------------------

function Brand() {
  return (
    <div className="flex items-center gap-2 px-1.5">
      <span aria-hidden className="text-[15px] font-bold tracking-[-0.15em] text-fg">{"///"}</span>
      <span className="text-[16px] font-semibold leading-none tracking-[-0.02em]">VDSA Jobs</span>
    </div>
  );
}

function NavItem({ icon, label, active, onClick, count, disabled }: { icon: ReactNode; label: string; active?: boolean; onClick: () => void; count?: number; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors disabled:opacity-40",
        active ? "bg-panel font-medium text-fg shadow-sm ring-1 ring-line" : "text-muted hover:bg-black/[0.035] hover:text-fg",
      )}
    >
      <span className={active ? "text-fg" : "text-subtle"}>{icon}</span>
      {label}
      {count !== undefined && <span className="ml-auto text-xs tabular-nums text-subtle">{count}</span>}
    </button>
  );
}

function TabButton({ icon, label, active, onClick }: { icon: ReactNode; label: string; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cx("flex w-16 flex-col items-center gap-1 py-1 text-[11px] font-medium transition-colors", active ? "text-fg" : "text-subtle")}
    >
      {icon}
      {label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Home

const subscribeHour = (cb: () => void) => {
  const t = setInterval(cb, 60_000);
  return () => clearInterval(t);
};
function useGreeting(): string {
  return useSyncExternalStore(
    subscribeHour,
    () => {
      const h = new Date().getHours();
      return h < 12 ? "Good morning." : h < 17 ? "Good afternoon." : "Good evening.";
    },
    () => "Welcome back.",
  );
}

function HomeView({
  jobs,
  dueJobs,
  counts,
  today,
  onOpen,
  onMove,
  onPaste,
  onSample,
  onNew,
  onColumn,
}: {
  jobs: Job[];
  dueJobs: Job[];
  counts: Record<Status, number>;
  today: string;
  onOpen: (job: Job) => void;
  onMove: (job: Job, status: Status, placement: Placement) => void;
  onPaste: () => void;
  onSample: () => void;
  onNew: () => void;
  onColumn: (s: Status) => void;
}) {
  const greeting = useGreeting();
  const recent = useMemo(() => {
    const due = new Set(dueJobs.map((j) => j.id));
    return jobs.filter((j) => !due.has(j.id)).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 4);
  }, [jobs, dueJobs]);
  const onStatusChange = useCallback((job: Job, s: Status) => onMove(job, s, "top"), [onMove]);
  const noop = useCallback(() => {}, []);

  const summary =
    jobs.length === 0
      ? "Paste a job post from the group to start tracking."
      : dueJobs.length > 0
        ? `${dueJobs.length} follow-up${dueJobs.length === 1 ? "" : "s"} due today · ${counts.saved} saved to apply.`
        : `${counts.saved} saved · ${counts.applied} applied · ${counts.interviewing} interviewing.`;

  return (
    <section className="mx-auto w-full max-w-3xl px-5 pt-8 md:px-10 md:pt-12">
      <p className="text-[12px] text-muted">Vanakkam DSA</p>
      <h1 className="mt-1.5 text-[32px] font-semibold leading-[1.1] tracking-[-0.03em] md:text-[36px]">{greeting}</h1>
      <p className="mt-3 text-[15px] leading-6 text-muted">{summary}</p>

      {jobs.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-line bg-surface/60 p-6">
          <h2 className="text-[15px] font-medium">Start with a job post</h2>
          <p className="mt-1.5 text-[14px] leading-6 text-muted">
            Copy a post from WhatsApp, LinkedIn or anywhere — we&apos;ll pull out the company, role, location and apply link.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="primary" onClick={onPaste}>
              <ClipboardPaste className="size-4" />
              Paste job posts
            </Button>
            <Button onClick={onNew}>
              <Plus className="size-4" />
              Add manually
            </Button>
          </div>
          <button type="button" onClick={onSample} className="mt-4 text-[13px] text-muted underline decoration-line-strong underline-offset-4 hover:text-fg">
            Try it with a sample post
          </button>
        </div>
      ) : (
        <>
          <div className="no-scrollbar -mx-5 mt-8 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:grid sm:grid-cols-5 sm:px-0">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onColumn(s)}
                className="flex w-[116px] shrink-0 flex-col items-start gap-3 rounded-xl border border-line bg-surface/50 p-3.5 text-left sm:w-auto transition-colors hover:border-line-strong hover:bg-surface"
              >
                <span className="flex items-center gap-1.5 text-[12px] text-muted">
                  <StatusDot status={s} />
                  {STATUS_LABEL[s]}
                </span>
                <span className="text-[26px] font-semibold leading-none tracking-tight tabular-nums">{counts[s]}</span>
              </button>
            ))}
          </div>

          {dueJobs.length > 0 && (
            <HomeSection title="Follow up today">
              {dueJobs.map((job) => (
                <JobCard key={job.id} job={job} today={today} dragging={false} onOpen={onOpen} onStatusChange={onStatusChange} onDragStart={noop} onDragEnd={noop} />
              ))}
            </HomeSection>
          )}

          {recent.length > 0 && (
          <HomeSection title="Recently updated">
            {recent.map((job) => (
              <JobCard key={job.id} job={job} today={today} dragging={false} onOpen={onOpen} onStatusChange={onStatusChange} onDragStart={noop} onDragEnd={noop} />
            ))}
          </HomeSection>
          )}
        </>
      )}
    </section>
  );
}

function HomeSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-9">
      <h2 className="mb-3 text-[13px] font-medium text-muted">{title}</h2>
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </div>
  );
}
