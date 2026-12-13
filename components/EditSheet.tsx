"use client";

import { ArrowUpRight, Check, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { formatTimestamp, todayLocal } from "@/lib/date";
import { isSafeHttpUrl, withStatus } from "@/lib/jobs";
import { EMPTY_FIELDS, FIELD_KEYS, STATUSES, STATUS_LABEL, type Job, type JobFields, type Status } from "@/lib/types";
import { Button, Field, Sheet, StatusDot, cx, inputClass } from "./ui";
import { ReferrersHint } from "./ReferrersHint";

type Draft = JobFields & { status: Status };

export type EditTarget = { mode: "edit"; job: Job } | { mode: "create"; status: Status };

interface Props {
  target: EditTarget | null;
  onClose: () => void;
  onSave: (draft: Draft, target: EditTarget) => void;
  onDelete: (job: Job) => void;
}

function toDraft(target: EditTarget): Draft {
  if (target.mode === "create") return withStatus({ ...EMPTY_FIELDS, status: "saved" }, target.status, todayLocal());
  const d = { ...EMPTY_FIELDS, status: target.job.status } as Draft;
  for (const k of FIELD_KEYS) d[k] = target.job[k];
  return d;
}

export function EditSheet({ target, onClose, onSave, onDelete }: Props) {
  return (
    <Sheet
      flush
      wide
      open={!!target}
      onClose={onClose}
      title={target?.mode === "edit" ? target.job.company || "Edit job" : "New job"}
      subtitle={target?.mode === "edit" ? target.job.role || undefined : "Add a job you found anywhere."}
    >
      {target && <EditForm key={target.mode === "edit" ? target.job.id : "new"} target={target} onClose={onClose} onSave={onSave} onDelete={onDelete} />}
    </Sheet>
  );
}

function EditForm({ target, onClose, onSave, onDelete }: Props & { target: EditTarget }) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(target));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  useEffect(() => {
    if (!confirmDelete) return;
    const t = setTimeout(() => setConfirmDelete(false), 4000);
    return () => clearTimeout(t);
  }, [confirmDelete]);

  const valid = draft.company.trim().length > 0;
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (valid) onSave({ ...draft, company: draft.company.trim() }, target);
  };

  const link = draft.apply_link.trim();
  const linkHint = !link ? null : isSafeHttpUrl(link) ? (
    <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-fg underline-offset-2 hover:underline">
      Open link <ArrowUpRight className="size-3" />
    </a>
  ) : (
    <span className="text-amber-700 dark:text-amber-400">Not a full http(s) URL, so it won&apos;t be clickable.</span>
  );

  const text = (key: keyof JobFields, label: string, props: { placeholder?: string; type?: string; inputMode?: "url" | "text"; autoFocus?: boolean } = {}, className?: string, hint?: ReactNode) => (
    <Field label={label} className={className} hint={hint}>
      {(id) => (
        <input
          id={id}
          type={props.type ?? "text"}
          inputMode={props.inputMode}
          value={draft[key]}
          placeholder={props.placeholder}
          data-autofocus={props.autoFocus || undefined}
          onChange={(e) => set(key, e.target.value)}
          className={cx(inputClass, "h-10")}
        />
      )}
    </Field>
  );

  return (
    <form
      id="edit-job"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
      }}
      className="flex flex-1 flex-col gap-7 pt-1"
    >
      <div className="grid gap-x-8 gap-y-7 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {/* Right column on desktop, first on phones: what you change most often. */}
        <div className="flex flex-col gap-7 md:order-2 md:rounded-xl md:border md:border-line md:bg-surface-2/50 md:p-4">
          <Section title="Application" single>
            <Field label="Status">
              {(id) => (
                <div className="relative">
                  <StatusDot status={draft.status} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                  <select
                    id={id}
                    value={draft.status}
                    onChange={(e) => setDraft((d) => withStatus(d, e.target.value as Status, todayLocal()))}
                    className={cx(inputClass, "h-10 appearance-none pl-7 font-medium")}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </Field>
            {draft.status === "saved" && (
              <Button variant="primary" onClick={() => setDraft((d) => withStatus(d, "applied", todayLocal()))}>
                <Check className="size-4" />I applied today
              </Button>
            )}
            {text("applied_on", "Applied on", { type: "date" })}
            {text("next_follow_up", "Next follow-up", { type: "date" })}
            {target.mode === "edit" && target.job.resume_doc_id ? (
              <a href={`/resume/${target.job.resume_doc_id}`} className="flex h-10 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-[13px] hover:border-line-strong">
                <span className="text-muted">Resume sent:</span> <span className="font-medium">open tailored resume</span>
              </a>
            ) : (
              target.mode === "edit" &&
              target.job.source_post_id && (
                <a href={`/resume/tailor?for=${target.job.source_post_id}`} className="flex h-10 items-center gap-2 rounded-lg border border-dashed border-line-strong px-3 text-[13px] text-muted hover:text-fg">
                  Tailor a resume for this job
                </a>
              )
            )}
            {target.mode === "edit" && <ReferrersHint company={target.job.company} postId={target.job.source_post_id || undefined} />}
            {text("referral", "Referral", { placeholder: "Who referred you?" })}
            {text("expected_ctc", "Your expected CTC", { placeholder: "e.g. 22 LPA" })}
            <Field label="Notes">
              {(id) => (
                <textarea id={id} rows={4} value={draft.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Interview rounds, contacts, prep…" className={cx(inputClass, "resize-y py-2.5 leading-6")} />
              )}
            </Field>
          </Section>
        </div>

        <div className="flex flex-col gap-7 md:order-1">
          <Section title="Job">
            {text("company", "Company *", { placeholder: "e.g. Qualcomm", autoFocus: target.mode === "create" }, "sm:col-span-2")}
            {text("role", "Role", { placeholder: "e.g. XR Software Engineer" }, "sm:col-span-2")}
            {text("location", "Location", { placeholder: "City, or Remote" })}
            {text("experience_required", "Experience", { placeholder: "e.g. 2–4 yrs" })}
            {text("salary_range", "Salary range", { placeholder: "e.g. 18–24 LPA" }, "sm:col-span-2")}
            {text("apply_link", "Apply link", { placeholder: "https://…", type: "url", inputMode: "url" }, "sm:col-span-2", linkHint)}
          </Section>

          <Section title="Job description" single>
            <Field label="Job description" hideLabel>
              {(id) => (
                <textarea id={id} rows={8} value={draft.jd} onChange={(e) => set("jd", e.target.value)} placeholder="Paste the JD here" className={cx(inputClass, "resize-y py-2.5 leading-6")} />
              )}
            </Field>
          </Section>
        </div>
      </div>

      {target.mode === "edit" && (
        <p className="text-xs text-subtle">
          Added {formatTimestamp(target.job.created_at)} · Updated {formatTimestamp(target.job.updated_at)}
        </p>
      )}

      {/* Sticky action bar at the bottom of the sheet. */}
      <div className="sticky bottom-0 -mx-5 mt-auto flex items-center gap-2 border-t border-line bg-panel px-5 py-3 md:-mx-6 md:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {target.mode === "edit" &&
          (confirmDelete ? (
            <Button variant="danger" onClick={() => onDelete(target.job)}>
              <Trash2 className="size-4" />
              Confirm delete
            </Button>
          ) : (
            <Button variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-400/10" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" />
              Delete
            </Button>
          ))}
        <div className="ml-auto flex gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!valid}>
            {target.mode === "edit" ? "Save" : "Add job"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Section({ title, children, single }: { title: string; children: ReactNode; single?: boolean }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">{title}</legend>
      <div className={cx("grid grid-cols-1 gap-3.5", !single && "sm:grid-cols-2")}>{children}</div>
    </fieldset>
  );
}
