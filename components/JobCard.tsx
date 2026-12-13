"use client";

import { ArrowUpRight, Bell, Check, ChevronDown, FileText, HandHeart, MapPin } from "lucide-react";
import Link from "next/link";
import { memo, type DragEvent } from "react";
import { formatShortDate } from "@/lib/date";
import { isFollowUpDue, isSafeHttpUrl } from "@/lib/jobs";
import { STATUSES, STATUS_LABEL, type Job, type Status } from "@/lib/types";
import { Chip, StatusDot, cx } from "./ui";

interface Props {
  job: Job;
  today: string;
  dragging: boolean;
  onOpen: (job: Job) => void;
  onStatusChange: (job: Job, status: Status) => void;
  onDragStart: (e: DragEvent, job: Job) => void;
  onDragEnd: () => void;
}

export const JobCard = memo(function JobCard({ job, today, dragging, onOpen, onStatusChange, onDragStart, onDragEnd }: Props) {
  const due = isFollowUpDue(job, today);
  const safeLink = isSafeHttpUrl(job.apply_link);
  const meta = [job.experience_required, job.salary_range].filter(Boolean);

  return (
    <article
      data-card-id={job.id}
      draggable
      onDragStart={(e) => onDragStart(e, job)}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(job)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onOpen(job);
        }
      }}
      tabIndex={0}
      aria-label={`${job.company}${job.role ? `, ${job.role}` : ""}`}
      className={cx(
        "group relative cursor-pointer rounded-xl border bg-surface p-3.5 text-left outline-none",
        "shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition-[border-color,box-shadow,opacity] hover:shadow-[0_6px_16px_-8px_rgba(16,24,40,0.18)]",
        due ? "border-rose-300 hover:border-rose-400" : "border-line hover:border-line-strong",
        "focus-visible:ring-2 focus-visible:ring-accent/25 md:cursor-grab md:active:cursor-grabbing",
        dragging && "opacity-40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 truncate text-[15px] font-semibold leading-5 tracking-tight">{job.company}</h3>
        {safeLink && (
          <a
            href={job.apply_link}
            target="_blank"
            rel="noopener noreferrer nofollow"
            onClick={(e) => e.stopPropagation()}
            draggable={false}
            aria-label={`Open apply link for ${job.company}`}
            title="Open apply link"
            className="-m-1.5 shrink-0 rounded-md p-1.5 text-subtle transition-colors hover:bg-surface-2 hover:text-fg"
          >
            <ArrowUpRight className="size-4" />
          </a>
        )}
      </div>

      {job.role && <p className="mt-0.5 line-clamp-2 text-[13.5px] leading-5 text-fg/80">{job.role}</p>}

      {(job.location || meta.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted">
          {job.location && (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{job.location}</span>
            </span>
          )}
          {meta.map((m) => (
            <span key={m} className="truncate before:mr-2 before:text-line-strong before:content-['·'] first:before:hidden">
              {m}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {job.status === "saved" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStatusChange(job, "applied");
              }}
              onKeyDown={(e) => e.stopPropagation()}
              draggable={false}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-primary px-2.5 text-xs font-medium text-primary-fg transition-colors hover:bg-primary-hover"
            >
              <Check className="size-3.5" />I applied
            </button>
          )}
          {due ? (
            <Chip tone="amber">
              <Bell className="size-3" />
              Follow-up due
            </Chip>
          ) : job.next_follow_up && job.status !== "offer" && job.status !== "closed" ? (
            <Chip>Follow up {formatShortDate(job.next_follow_up)}</Chip>
          ) : null}
          {job.applied_on && job.status !== "saved" && <Chip>Applied {formatShortDate(job.applied_on)}</Chip>}
          {job.referral && (
            <Chip tone={/^Referred by /.test(job.referral) ? "sky" : "neutral"}>
              <HandHeart className="size-3" />
              <span className="max-w-[160px] truncate">{job.referral}</span>
            </Chip>
          )}
          {job.resume_doc_id && (
            <Link
              href={`/resume/${job.resume_doc_id}`}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              draggable={false}
              title="Open the resume you sent"
              className="inline-flex h-6 items-center gap-1 rounded-full bg-sky-50 px-2 text-[11.5px] font-medium text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100"
            >
              <FileText className="size-3" /> Resume sent
            </Link>
          )}
        </div>

        {/* Status pill: a native select for fast, accessible changes on phones. */}
        <label
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="relative ml-auto inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface pl-2.5 pr-1.5 text-xs font-medium text-muted transition-colors hover:border-line-strong hover:text-fg focus-within:ring-2 focus-within:ring-fg/15"
        >
          <StatusDot status={job.status} />
          {STATUS_LABEL[job.status]}
          <ChevronDown className="size-3.5" />
          <select
            aria-label={`Status for ${job.company}`}
            value={job.status}
            onChange={(e) => onStatusChange(job, e.target.value as Status)}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
    </article>
  );
});
