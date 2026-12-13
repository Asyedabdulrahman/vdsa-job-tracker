"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { POST_DRAG_TYPE } from "@/lib/feed";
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
  /** A job-feed post was dropped on a column. */
  onDropPost?: (postId: string, status: Status, placement: Placement) => void;
}

interface DropTarget {
  status: Status;
  before: string | null; // card id, or null for the end of the column
}

export function Board({ columns, today, searching, activeTab, onOpen, onMove, onDropPost }: Props) {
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

  // A feed card dragged here but dropped elsewhere never reaches our handlers: clear the highlight.
  useEffect(() => {
    const clear = () => setTarget(null);
    window.addEventListener("dragend", clear);
    window.addEventListener("drop", clear);
    return () => {
      window.removeEventListener("dragend", clear);
      window.removeEventListener("drop", clear);
    };
  }, []);

  const onColumnDragOver = (e: DragEvent<HTMLElement>, status: Status) => {
    const fromFeed = !dragJob.current && !!onDropPost && e.dataTransfer.types.includes(POST_DRAG_TYPE);
    if (!dragJob.current && !fromFeed) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = fromFeed ? "copy" : "move";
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
    const postId = job ? "" : e.dataTransfer.getData(POST_DRAG_TYPE);
    onDragEnd();
    if (job) onMove(job, status, before ? { before } : "end");
    else if (postId && onDropPost) onDropPost(postId, status, before ? { before } : "end");
  };

  const onStatusChange = useCallback((job: Job, status: Status) => onMove(job, status, "top"), [onMove]);

  return (
    <div className="scroll-thin flex gap-2.5 md:h-full md:overflow-x-auto">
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
                "w-full flex-col md:flex md:min-h-0 md:w-auto md:min-w-[188px] md:flex-1 md:basis-0 md:rounded-xl md:border md:p-2 md:transition-colors",
                status === activeTab ? "flex" : "hidden",
                isTarget ? "md:border-line-strong md:bg-surface-2" : "md:border-transparent md:bg-surface-2/70",
              )}
            >
              <header className="hidden items-center gap-2 px-1.5 pb-3 pt-1 md:flex">
                <StatusDot status={status} />
                <h2 className="text-[13px] font-semibold tracking-tight">{STATUS_LABEL[status]}</h2>
                <span className="text-xs tabular-nums text-subtle">{jobs.length}</span>
              </header>

              <div className="scroll-thin flex min-h-24 flex-col gap-2.5 md:-mr-1 md:min-h-0 md:flex-1 md:gap-2 md:overflow-y-auto md:overflow-x-hidden md:pr-1">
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
                      "flex items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center text-[13px] leading-5 text-muted",
                      isTarget ? "border-accent/50 bg-accent-soft/60 text-accent-ink" : "border-line",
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
    <nav aria-label="Columns" className="no-scrollbar -mx-4 overflow-x-auto px-4 md:hidden">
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
                on ? "bg-primary text-primary-fg shadow-sm" : "text-muted hover:text-fg",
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
  return <div aria-hidden className="mx-1 mb-2 h-0.5 rounded-full bg-accent" />;
}
