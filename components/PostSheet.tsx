"use client";

import { useState, type FormEvent } from "react";
import type { FeedPost, PostPatch } from "@/lib/feed";
import { Button, Field, Sheet, cx, inputClass } from "./ui";

type Draft = Required<PostPatch>;

const FIELDS: { key: keyof Draft; label: string; placeholder: string; wide?: boolean; type?: string }[] = [
  { key: "company", label: "Company *", placeholder: "e.g. Qualcomm", wide: true },
  { key: "role", label: "Role", placeholder: "e.g. XR Software Engineer", wide: true },
  { key: "location", label: "Location", placeholder: "City, or Remote" },
  { key: "experience_required", label: "Experience", placeholder: "e.g. 2–4 yrs" },
  { key: "salary_range", label: "Salary range", placeholder: "e.g. 18–24 LPA", wide: true },
  { key: "apply_link", label: "Apply link", placeholder: "https://…", wide: true, type: "url" },
];

/** Admin: edit a post in the job feed. */
export function PostSheet({ post, onClose, onSave }: { post: FeedPost | null; onClose: () => void; onSave: (id: string, patch: PostPatch) => void }) {
  return (
    <Sheet flush open={!!post} onClose={onClose} title={post ? `Edit ${post.company}` : ""} subtitle="Changes show in every member's job feed.">
      {post && <PostForm key={post.id} post={post} onClose={onClose} onSave={onSave} />}
    </Sheet>
  );
}

function PostForm({ post, onClose, onSave }: { post: FeedPost; onClose: () => void; onSave: (id: string, patch: PostPatch) => void }) {
  const [draft, setDraft] = useState<Draft>({
    company: post.company,
    role: post.role,
    location: post.location,
    experience_required: post.experience_required,
    salary_range: post.salary_range,
    apply_link: post.apply_link,
    jd: post.jd,
  });
  const valid = draft.company.trim().length > 0;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onSave(post.id, { ...draft, company: draft.company.trim() });
  };

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-5 pt-1">
      <div className="grid gap-3.5 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <Field key={f.key} label={f.label} className={f.wide ? "sm:col-span-2" : undefined}>
            {(id) => (
              <input
                id={id}
                type={f.type ?? "text"}
                value={draft[f.key]}
                placeholder={f.placeholder}
                onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                className={cx(inputClass, "h-10")}
              />
            )}
          </Field>
        ))}
        <Field label="Job description" className="sm:col-span-2">
          {(id) => (
            <textarea id={id} rows={6} value={draft.jd} onChange={(e) => setDraft((d) => ({ ...d, jd: e.target.value }))} className={cx(inputClass, "resize-y py-2.5 leading-6")} />
          )}
        </Field>
      </div>
      <div className="sticky bottom-0 -mx-5 mt-auto flex items-center justify-end gap-2 border-t border-line bg-panel px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:-mx-6 md:px-6">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!valid}>
          Save
        </Button>
      </div>
    </form>
  );
}
