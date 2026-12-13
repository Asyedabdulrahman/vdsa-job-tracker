"use client";

/** How well the member fits a job: a small badge for cards and a panel for the job pop-up. */
import { Check, FileText, Minus, Sparkles } from "lucide-react";
import Link from "next/link";
import type { Fit, MatchBreakdown } from "@/lib/match";
import { cx } from "./ui";

const TONE: Record<MatchBreakdown["label"], string> = {
  "Strong fit": "bg-emerald-50 text-emerald-800 ring-emerald-200",
  "Good fit": "bg-sky-50 text-sky-800 ring-sky-200",
  Stretch: "bg-amber-50 text-amber-800 ring-amber-200",
  "Low fit": "bg-surface-2 text-muted ring-line",
};

export function MatchBadge({ match, className }: { match: MatchBreakdown; className?: string }) {
  return (
    <span
      title={`${match.score}% match: ${match.label}`}
      className={cx("inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-1.5 text-[11px] font-semibold tabular-nums ring-1", TONE[match.label], className)}
    >
      {match.score}%<span className="hidden font-medium sm:inline">· {match.label}</span>
    </span>
  );
}

const FIT_TEXT: Record<Fit, string> = { fit: "Fits", partial: "Close", miss: "Doesn't fit", unknown: "Not stated" };

function FitRow({ label, fit }: { label: string; fit: Fit }) {
  return (
    <div className="flex items-center justify-between text-[13px]">
      <span className="text-muted">{label}</span>
      <span className={cx("font-medium", fit === "fit" ? "text-emerald-700" : fit === "partial" ? "text-amber-700" : fit === "miss" ? "text-rose-700" : "text-subtle")}>
        {FIT_TEXT[fit]}
      </span>
    </div>
  );
}

/** Score, matched and missing skills, and the way to close the gap. */
export function MatchPanel({ match, postId, needsProfile }: { match: MatchBreakdown | null; postId: string; needsProfile?: boolean }) {
  if (!match || needsProfile) {
    return (
      <div className="rounded-xl border border-line bg-surface p-4">
        <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">
          <Sparkles className="size-3.5" /> Your match
        </h3>
        <p className="mt-2 text-[13px] leading-5 text-muted">Upload your resume or add skills to see how well you fit this job, and what to add.</p>
        <Link href="/resume" className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2.5 text-[13px] font-medium hover:bg-surface-2">
          <FileText className="size-3.5" /> Add my resume
        </Link>
      </div>
    );
  }
  const weak = match.score < 80 && match.missing.length > 0;
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">
          <Sparkles className="size-3.5" /> Your match
        </h3>
        <MatchBadge match={match} />
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${match.score}%` }} />
      </div>

      {match.limited ? (
        <p className="mt-3 text-[12.5px] leading-5 text-muted">This post doesn&apos;t list skills, so the score uses experience, location and role only.</p>
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          {match.matched.length > 0 && (
            <div>
              <p className="mb-1.5 text-[12px] font-medium text-muted">You have</p>
              <div className="flex flex-wrap gap-1">
                {match.matched.map((s) => (
                  <span key={s} className="inline-flex h-6 items-center gap-1 rounded-full bg-emerald-50 px-2 text-[12px] text-emerald-800 ring-1 ring-emerald-200">
                    <Check className="size-3" />
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
          {match.missing.length > 0 && (
            <div>
              <p className="mb-1.5 text-[12px] font-medium text-muted">Missing from your profile</p>
              <div className="flex flex-wrap gap-1">
                {match.missing.map((s) => (
                  <span key={s} className="inline-flex h-6 items-center gap-1 rounded-full bg-surface-2 px-2 text-[12px] text-muted ring-1 ring-line">
                    <Minus className="size-3" />
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
        <FitRow label="Experience" fit={match.experience} />
        <FitRow label="Location" fit={match.location} />
        <FitRow label="Role" fit={match.role} />
      </div>

      <Link
        href={`/resume/tailor?post=${postId}`}
        className={cx(
          "mt-3.5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium transition-colors",
          weak ? "bg-primary text-primary-fg shadow-primary hover:bg-primary-hover" : "border border-line bg-surface-2/60 hover:bg-surface-2",
        )}
      >
        <FileText className="size-3.5" />
        Tailor my resume for this job
      </Link>
      {weak && <p className="mt-1.5 text-center text-[11.5px] text-subtle">Add the skills you really have, and reword your bullets for this job.</p>}
    </div>
  );
}
