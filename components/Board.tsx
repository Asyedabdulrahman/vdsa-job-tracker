"use client";

import { useCallback, useRef, useState, type DragEvent } from "react";
import type { Placement } from "@/lib/store";
import { STATUSES, STATUS_LABEL, type Job, type Status } from "@/lib/types";
import { JobCard } from "./JobCard";
import { StatusDot, cx } from "./ui";

const EMPTY_COPY: Record<Status, string> = {
  saved: "Jobs you want to apply to land here.",
  applied: "Move a job here once you've applied — we'll stamp the date.",
  interviewing: "Track interview rounds here.",
  offer: "Fingers crossed. Offers show up here.",
  closed: "Rejected, withdrawn or expired.",
};

interface Props {
  columns: Record<Status, Job[]>;
  today: string;
  searching: boolean;
  activeTab: Status;
  onOpen: (job: Job) => void;
  onMove: (job: Job, status: Status, placement: Placement) => void;
}

interface DropTarget {
  status: Status;
  before: string | null; // card id, or null for the end of the column
}

export function Board({ columns, today, searching, activeTab, onOpen, onMove }: Props) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const dragJob = useRef<Job | null>(null);

  const onDragStart = useCallback((e: DragEvent, job: Job) => {
    dragJob.current = job;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", job.id);
    // Defer so the browser snapshots the card before we fade it.
    requestAnimationFrame(() => setDragId(job.id));
  }, []);

  const onDragEnd = useCallback(() => {
    dragJob.current = null;
    setDragId(null);
    setTarget(null);
  }, []);

  const onColumnDragOver = (e: DragEvent<HTMLElement>, status: Status) => {
    if (!dragJob.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const cards = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-card-id]")].filter(
      (el) => el.dataset.cardId !== dragJob.current?.id,
    );
    const next = cards.find((el) => {
      const r = el.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    const before = next?.dataset.cardId ?? null;
    setTarget((t) => (t?.status === status && t.before === before ? t : { status, before }));
  };

  const onColumnDrop = (e: DragEvent, status: Status) => {
    e.preventDefault();
    const job = dragJob.current;
    const before = target?.status === status ? target.before : null;
    onDragEnd();
    if (!job) return;
    onMove(job, status, before ? { before } : "end");
  };

  const onStatusChange = useCallback((job: Job, status: Status) => onMove(job, status, "top"), [onMove]);

  return (
    <div className="scroll-thin flex gap-3 md:-mx-10 md:overflow-x-auto md:px-10 md:pb-6">
        {STATUSES.map((status) => {
          const jobs = columns[status];
          const isTarget = target?.status === status;
          return (
            <section
              key={status}
              aria-label={STATUS_LABEL[status]}
              onDragOver={(e) => onColumnDragOver(e, status)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setTarget((t) => (t?.status === status ? null : t));
              }}
              onDrop={(e) => onColumnDrop(e, status)}
              className={cx(
                "w-full flex-col md:flex md:w-[272px] md:shrink-0 md:rounded-xl md:border md:p-2 md:transition-colors lg:w-auto lg:min-w-[220px] lg:flex-1",
                status === activeTab ? "flex" : "hidden",
                isTarget ? "md:border-line-strong md:bg-white/[0.035]" : "md:border-transparent md:bg-white/[0.012]",
              )}
            >
              <header className="hidden items-center gap-2 px-1.5 pb-3 pt-1 md:flex">
                <StatusDot status={status} />
                <h2 className="text-[13px] font-semibold tracking-tight">{STATUS_LABEL[status]}</h2>
                <span className="text-xs tabular-nums text-subtle">{jobs.length}</span>
              </header>

              <div className="flex min-h-24 flex-col gap-2.5 md:gap-2">
                {jobs.map((job) => (
                  <div key={job.id}>
                    {isTarget && target.before === job.id && <DropLine />}
                    <JobCard
                      job={job}
                      today={today}
                      dragging={dragId === job.id}
                      onOpen={onOpen}
                      onStatusChange={onStatusChange}
                      onDragStart={onDragStart}
                      onDragEnd={onDragEnd}
                    />
                  </div>
                ))}
                {isTarget && target.before === null && jobs.length > 0 && <DropLine />}
                {jobs.length === 0 && (
                  <div
                    className={cx(
                      "flex flex-1 items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center text-[13px] leading-5 text-muted",
                      isTarget ? "border-fg/40 text-fg" : "border-line",
                    )}
                  >
                    {isTarget ? "Drop here" : searching ? "No matches in this column." : EMPTY_COPY[status]}
                  </div>
                )}
              </div>
            </section>
          );
        })}
    </div>
  );
}

/** Phone: one column at a time, picked with these tabs. */
export function StatusTabs({
  counts,
  active,
  onChange,
}: {
  counts: Record<Status, number>;
  active: Status;
  onChange: (s: Status) => void;
}) {
  return (
    <nav aria-label="Columns" className="no-scrollbar -mx-5 overflow-x-auto px-5 md:hidden">
      <div className="inline-flex gap-0.5 rounded-lg border border-line bg-surface-2/50 p-0.5">
        {STATUSES.map((s) => {
          const on = s === active;
          return (
            <button
              key={s}
              type="button"
              onClick={() => onChange(s)}
              aria-pressed={on}
              className={cx(
                "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-colors",
                on ? "bg-accent text-accent-fg shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              {STATUS_LABEL[s]}
              <span className={cx("tabular-nums text-[12px]", on ? "opacity-50" : "text-subtle")}>{counts[s]}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function DropLine() {
  return <div aria-hidden className="mx-1 mb-2 h-0.5 rounded-full bg-fg/70" />;
}
