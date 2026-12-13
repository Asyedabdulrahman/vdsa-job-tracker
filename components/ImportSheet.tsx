"use client";

import { Check, ClipboardPaste, Link2, MapPin } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { linkHost } from "@/lib/jobs";
import { findDuplicates, parseJobPosts, type ParsedJob } from "@/lib/parser";
import type { NewJob } from "@/lib/store";
import { Button, Chip, Sheet, cx, inputClass } from "./ui";

export const SAMPLE_POSTS = `🚀 *Hiring Alert* 🚀

*Company* : Qualcomm
*Role* : XR Software Engineer (All Levels - Multiple Positions)
*Location* : Bengaluru, Karnataka, India
*Link* : https://careers.qualcomm.com/careers/job/446721052756?domain=qualcomm.com&hl=en

Company: Atlassian
Roles:
1. Senior Frontend Engineer
2. Site Reliability Engineer
Exp: 3-6 yrs
Apply: https://www.atlassian.com/company/careers

Razorpay is hiring Backend Engineers in Bengaluru! https://razorpay.com/jobs/`;

interface Props {
  open: boolean;
  initialText?: string;
  existing: { apply_link: string; company: string; role?: string }[];
  onClose: () => void;
  onAdd: (jobs: NewJob[]) => void;
  /** "feed": an admin publishing to everyone's job feed instead of adding to their own board. */
  mode?: "board" | "feed";
}

export function ImportSheet({ open, initialText = "", existing, onClose, onAdd, mode = "board" }: Props) {
  const feed = mode === "feed";
  return (
    <Sheet
      flush
      open={open}
      onClose={onClose}
      title={feed ? "Post jobs to the feed" : "Paste job posts"}
      subtitle={feed ? "Every member sees these in their job feed. Paste as many posts as you like." : "WhatsApp, LinkedIn, email or a list of links — paste as many as you like."}
    >
      {open && <ImportForm key={initialText} initialText={initialText} existing={existing} onClose={onClose} onAdd={onAdd} mode={mode} />}
    </Sheet>
  );
}

interface Override {
  company?: string;
  include?: boolean;
}

function ImportForm({ initialText = "", existing, onClose, onAdd, mode = "board" }: Omit<Props, "open">) {
  const feed = mode === "feed";
  const [text, setText] = useState(initialText);
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const deferred = useDeferredValue(text);

  const parsed = useMemo(() => parseJobPosts(deferred), [deferred]);
  const dupes = useMemo(() => findDuplicates(parsed, existing), [parsed, existing]);

  const rows = parsed.map((job, i) => {
    const key = `${i}|${job.company}|${job.role}|${job.apply_link}`;
    const o = overrides[key] ?? {};
    const company = (o.company ?? job.company).trim();
    const dupe = dupes[i];
    const include = !!company && (o.include ?? !dupe);
    return { key, job, company, dupe, include, companyEdited: o.company !== undefined };
  });
  const selected = rows.filter((r) => r.include);

  const patch = (key: string, o: Override) => setOverrides((all) => ({ ...all, [key]: { ...all[key], ...o } }));

  const add = () => {
    onAdd(
      selected.map(({ job, company }): NewJob => ({
        company,
        role: job.role,
        location: job.location,
        experience_required: job.experience_required,
        salary_range: job.salary_range,
        apply_link: job.apply_link,
        jd: job.jd,
      })),
    );
  };

  const pasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) setText((t) => (t.trim() ? `${t}\n\n${clip}` : clip));
    } catch {
      /* permission denied: the user can still paste manually */
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-5 pt-1">
      <div className="relative">
        <textarea
          data-autofocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          spellCheck={false}
          placeholder={"Company : Qualcomm\nRole : XR Software Engineer\nLocation : Bengaluru\nLink : https://careers.qualcomm.com/…\n\n— or —\n\nRazorpay is hiring Backend Engineers in Bengaluru https://…"}
          className={cx(inputClass, "min-h-44 resize-y py-3 font-mono text-[13px] leading-6 sm:text-[13px]")}
        />
        <div className="mt-2 flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={pasteFromClipboard}>
            <ClipboardPaste className="size-3.5" />
            Paste from clipboard
          </Button>
          {text && (
            <Button size="sm" variant="ghost" onClick={() => setText("")}>
              Clear
            </Button>
          )}
          {!text && (
            <Button size="sm" variant="ghost" onClick={() => setText(SAMPLE_POSTS)}>
              Try a sample
            </Button>
          )}
        </div>
      </div>

      <section aria-live="polite" className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">Preview</h3>
          {parsed.length > 0 && (
            <span className="text-xs text-muted">
              {parsed.length} found · {selected.length} selected
            </span>
          )}
        </div>

        {parsed.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong/70 px-4 py-8 text-center text-[13px] leading-5 text-muted">
            {text.trim() ? "No jobs recognised yet. Add a company name or an apply link." : "Parsed jobs will show up here as you paste."}
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map(({ key, job, company, dupe, include, companyEdited }) => (
              <li
                key={key}
                className={cx(
                  "flex gap-3 rounded-xl border p-3 transition-colors",
                  include ? "border-line-strong bg-surface" : "border-line bg-surface-2/50",
                )}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={include}
                  aria-label={`Include ${company || "this job"}`}
                  disabled={!company}
                  onClick={() => patch(key, { include: !include })}
                  className={cx(
                    "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors disabled:opacity-40",
                    include ? "border-primary bg-primary text-primary-fg" : "border-line-strong bg-surface",
                  )}
                >
                  {include && <Check className="size-3.5" strokeWidth={3} />}
                </button>

                <div className={cx("min-w-0 flex-1", !include && "opacity-70")}>
                  {job.company && !companyEdited ? (
                    <p className="truncate text-[14px] font-semibold leading-5">{company}</p>
                  ) : (
                    <input
                      value={company}
                      onChange={(e) => patch(key, { company: e.target.value, include: e.target.value.trim() ? true : undefined })}
                      placeholder="Add company name"
                      aria-label="Company name"
                      className={cx(inputClass, "h-8 text-[14px] font-semibold sm:text-[14px]")}
                    />
                  )}
                  {job.role && <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-fg/80">{job.role}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {job.location && (
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <MapPin className="size-3 shrink-0" />
                        <span className="truncate">{job.location}</span>
                      </span>
                    )}
                    {job.experience_required && <span>{job.experience_required}</span>}
                    {job.salary_range && <span>{job.salary_range}</span>}
                    {job.apply_link && (
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <Link2 className="size-3 shrink-0" />
                        <span className="truncate">{linkHost(job.apply_link)}</span>
                      </span>
                    )}
                  </div>
                  <Chips job={job} company={company} dupe={dupe} feed={feed} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="sticky bottom-0 -mx-5 mt-auto flex items-center gap-2 border-t border-line bg-panel px-5 py-3 md:-mx-6 md:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <p className="hidden text-xs text-muted sm:block">Duplicates are unticked — tick to add anyway.</p>
        <div className="ml-auto flex gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={selected.length === 0} onClick={add}>
            {feed
              ? `Publish ${selected.length || ""} ${selected.length === 1 ? "job" : "jobs"}`.replace("  ", " ")
              : selected.length
                ? `Add ${selected.length} to Saved`
                : "Add to Saved"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Chips({ job, company, dupe, feed }: { job: ParsedJob; company: string; dupe: ReturnType<typeof findDuplicates>[number]; feed: boolean }) {
  const chips = [];
  if (dupe?.existing) chips.push(<Chip key="d" tone="amber">Duplicate · already {feed ? "in the feed" : "saved"}{dupe.existing ? ` (${dupe.existing})` : ""}</Chip>);
  if (dupe?.inBatch) chips.push(<Chip key="b" tone="amber">Duplicate in this paste</Chip>);
  if (!company) chips.push(<Chip key="c" tone="rose">Company needed</Chip>);
  for (const w of job.warnings) {
    if (w === "Company missing") continue;
    chips.push(<Chip key={w}>{w}</Chip>);
  }
  return chips.length ? <div className="mt-2 flex flex-wrap gap-1.5">{chips}</div> : null;
}
