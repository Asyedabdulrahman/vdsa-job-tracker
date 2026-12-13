"use client";

/**
 * Resume & skills: upload a PDF, confirm the skills found in it, and manage resume versions
 * (the main one plus copies tailored for jobs).
 */
import { Check, Download, FilePlus2, FileText, Loader2, Star, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/feed";
import type { ParsedResume } from "@/lib/resumeParse";
import type { Profile } from "@/lib/profile";
import { useApp } from "./AppShell";
import { Button, cx } from "./ui";

/** "3h ago", "just now", "yesterday", "5 Dec": reads well mid-sentence. */
const relativeTime = (iso: string) => {
  const t = timeAgo(iso);
  return /^[A-Z][a-z]/.test(t) && !/^[A-Z][a-z]{2} /.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
};

interface ResumeInfo {
  id: string;
  fileName: string;
  size: number;
  parser: string;
  parseStatus: string;
  parsed: ParsedResume | null;
  uploadedAt: string;
}

export interface DocSummary {
  id: string;
  title: string;
  isBase: boolean;
  postId: string;
  updatedAt: string;
}

export function ResumeView() {
  const { profile, posts, fail, notify, reloadSession } = useApp();
  const router = useRouter();
  const welcome = useSearchParams().get("welcome") === "1";
  const [resume, setResume] = useState<ResumeInfo | null>(null);
  const [ai, setAi] = useState(false);
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [r, d] = await Promise.all([api<{ resume: ResumeInfo | null; ai: boolean }>("/api/resume"), api<{ docs: DocSummary[] }>("/api/resume-docs")]);
      setResume(r.resume);
      setAi(r.ai);
      setDocs(d.docs);
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  useEffect(() => {
    // Loading the page's data on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.type && file.type !== "application/pdf") return fail(new Error("Please upload your resume as a PDF."));
    if (file.size > 5 * 1024 * 1024) return fail(new Error("Please upload a PDF under 5 MB."));
    setUploading(true);
    const form = new FormData();
    form.set("file", file);
    try {
      const r = await api<{ resume: ResumeInfo; profile: Profile }>("/api/resume", { form });
      setResume(r.resume);
      await Promise.all([reloadSession(), load()]);
      const found = r.profile.suggestedSkills.length;
      notify("Resume read", found ? `Found ${found} skills. Confirm the ones you really have below.` : "Your profile and main resume are updated.");
    } catch (e) {
      fail(e);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const newVersion = async () => {
    try {
      const r = await api<{ doc: DocSummary }>("/api/resume-docs", { body: {} });
      router.push(`/resume/${r.doc.id}`);
    } catch (e) {
      fail(e);
    }
  };

  const makeMain = async (d: DocSummary) => {
    try {
      await api(`/api/resume-docs/${d.id}`, { method: "PUT", body: { isBase: true } });
      notify(`"${d.title}" is now your main resume`);
      await load();
    } catch (e) {
      fail(e);
    }
  };

  const remove = async (d: DocSummary) => {
    if (!window.confirm(`Delete "${d.title}"? This can't be undone.`)) return;
    try {
      await api(`/api/resume-docs/${d.id}`, { method: "DELETE" });
      setDocs((list) => list?.filter((x) => x.id !== d.id) ?? null);
    } catch (e) {
      fail(e);
    }
  };

  if (!profile) return null;
  const postName = (id: string) => {
    const p = posts.find((x) => x.id === id);
    return p ? `${p.company}${p.role ? ` · ${p.role}` : ""}` : "";
  };

  return (
    <section className="mx-auto w-full min-w-0 max-w-3xl px-4 pb-16 pt-4 md:px-6 md:pt-6">
      <header>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">Resume &amp; skills</p>
        <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em]">
          {welcome ? (
            <>
              You&apos;re in. <span className="font-serif font-normal italic">Now add your resume.</span>
            </>
          ) : (
            "Your resume"
          )}
        </h1>
        <p className="mt-1 text-[13.5px] leading-6 text-muted">
          We read your resume to find your skills and experience, then score every job for you and show what to add.
          {welcome && (
            <>
              {" "}
              <Link href="/" className="font-medium text-fg underline decoration-line-strong underline-offset-2">
                Skip for now
              </Link>
            </>
          )}
        </p>
      </header>

      {/* Upload */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void upload(e.dataTransfer.files[0]);
        }}
        className={cx(
          "mt-5 rounded-2xl border border-dashed p-5 transition-colors",
          drag ? "border-accent bg-accent/5" : "border-line-strong bg-surface",
        )}
      >
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} />
        {uploading ? (
          <div className="flex items-center gap-3 py-2">
            <Loader2 className="size-5 animate-spin text-accent" />
            <div>
              <p className="text-[14px] font-medium">Reading your resume…</p>
              <p className="text-[12.5px] text-muted">This takes a few seconds.</p>
            </div>
          </div>
        ) : resume ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-surface-2 ring-1 ring-line">
              <FileText className="size-5 text-muted" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">{resume.fileName}</p>
              <p className="text-[12.5px] text-muted">
                Uploaded {relativeTime(resume.uploadedAt)} · {(resume.size / 1024).toFixed(0)} KB · read {resume.parser === "ai" ? "by AI" : "with keywords"}
              </p>
            </div>
            <a href="/api/resume/file" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[13px] font-medium hover:bg-surface-2">
              <Download className="size-3.5" /> PDF
            </a>
            <Button size="sm" onClick={() => fileRef.current?.click()}>
              <Upload className="size-3.5" /> Replace
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center py-4 text-center">
            <Upload className="size-6 text-subtle" />
            <p className="mt-2 text-[14px] font-medium">Drop your resume PDF here</p>
            <p className="mt-0.5 text-[12.5px] text-muted">PDF up to 5 MB, with selectable text (not a scan).</p>
            <Button variant="primary" className="mt-3" onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" /> Choose PDF
            </Button>
          </div>
        )}
        <p className="mt-3 text-[11.5px] leading-5 text-subtle">
          {ai
            ? "Your resume is read by an AI model (Claude) to pull out skills and experience. It is stored privately; only you can see it."
            : "Your resume is read on our server to pull out skills and experience. It is stored privately; only you can see it."}
        </p>
      </div>

      {profile.suggestedSkills.length > 0 && <ConfirmSkills key={profile.suggestedSkills.join("|")} suggested={profile.suggestedSkills} />}

      {/* Versions */}
      <div className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold">Resume versions</h2>
            <p className="text-[12.5px] text-muted">Edit your main resume, or make a copy tailored for one job.</p>
          </div>
          <Button size="sm" onClick={() => void newVersion()}>
            <FilePlus2 className="size-3.5" /> New version
          </Button>
        </div>
        <ul className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface">
          {docs === null && <li className="h-16 animate-pulse bg-surface-2/60" />}
          {docs?.length === 0 && (
            <li className="px-4 py-6 text-center text-[13px] text-muted">
              No resume yet. Upload a PDF above, or{" "}
              <button type="button" onClick={() => void newVersion()} className="font-medium text-fg underline decoration-line-strong underline-offset-2">
                start from a blank one
              </button>
              .
            </li>
          )}
          {docs?.map((d) => (
            <li key={d.id} className="group flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-surface-2/50">
              <Link href={`/resume/${d.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-lg ring-1", d.isBase ? "bg-accent/10 text-accent ring-accent/30" : "bg-surface-2 text-muted ring-line")}>
                  {d.isBase ? <Star className="size-4" /> : <FileText className="size-4" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-medium">
                    {d.title}
                    {d.isBase && <span className="ml-2 rounded-full bg-surface-2 px-1.5 py-0.5 align-middle text-[10.5px] font-semibold uppercase tracking-wide text-muted">Main</span>}
                  </span>
                  <span className="block truncate text-[12px] text-muted">
                    {d.postId && postName(d.postId) ? `For ${postName(d.postId)} · ` : ""}Edited {relativeTime(d.updatedAt)}
                  </span>
                </span>
              </Link>
              {!d.isBase && (
                <div className="flex shrink-0 items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
                  <button type="button" onClick={() => void makeMain(d)} title="Make this the main resume" className="flex size-8 items-center justify-center rounded-lg text-subtle hover:bg-surface-2 hover:text-fg">
                    <Star className="size-4" />
                  </button>
                  <button type="button" onClick={() => void remove(d)} title="Delete" className="flex size-8 items-center justify-center rounded-lg text-subtle hover:bg-rose-50 hover:text-rose-700">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Skills found in the resume: the member keeps the ones they really have. */
function ConfirmSkills({ suggested }: { suggested: string[] }) {
  const { fail, reloadSession, notify } = useApp();
  const [picked, setPicked] = useState<Set<string>>(() => new Set(suggested));
  const [busy, setBusy] = useState(false);
  const toggle = (s: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      return n;
    });
  const save = async () => {
    setBusy(true);
    try {
      await api("/api/skills", { body: { confirm: [...picked] } });
      await reloadSession();
      notify(`Added ${picked.size} skills`, "Your job matches are updated.");
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };
  return (
    <div className="mt-5 rounded-2xl border border-accent/30 bg-accent/5 p-4 md:p-5">
      <h2 className="text-[15px] font-semibold">We found {suggested.length} skills in your resume</h2>
      <p className="mt-0.5 text-[13px] text-muted">Keep the ones you could talk about in an interview. Tap to unselect.</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {suggested.map((s) => {
          const on = picked.has(s);
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(s)}
              className={cx("flex h-8 items-center gap-1 rounded-full px-3 text-[13px] ring-1 transition-colors", on ? "bg-surface font-medium text-fg ring-line-strong" : "bg-transparent text-subtle line-through ring-line")}
            >
              {on && <Check className="size-3.5 text-emerald-600" />}
              {s}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Button variant="primary" disabled={busy} onClick={() => void save()}>
          {busy ? "Saving…" : `Add ${picked.size} skills to my profile`}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => setPicked(new Set())}>
          Unselect all
        </Button>
      </div>
    </div>
  );
}
