"use client";

/**
 * The resume builder: an editor on the left and a classic one-column (LaTeX-style) preview on
 * the right, saved as you type. A resume made for a job also shows the tailoring panel: the live
 * match score, the job's missing keywords to answer honestly, and AI rewrites of bullets.
 */
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Download,
  FileCode2,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { extractRequirements, scoreMatch, type MatchBreakdown } from "@/lib/match";
import { matchProfileOf } from "@/lib/profile";
import {
  SECTION_TITLES,
  addSkillsToDoc,
  docSkills,
  emptyItem,
  emptySection,
  replaceBullet,
  rid,
  toLatex,
  type ResumeDoc,
  type ResumeItem,
  type ResumeSection,
  type SectionKind,
} from "@/lib/resumeDoc";
import { useApp } from "./AppShell";
import { MatchBadge } from "./Match";
import { Button, cx, inputClass } from "./ui";

interface DocFull {
  id: string;
  title: string;
  isBase: boolean;
  postId: string;
  updatedAt: string;
  content: ResumeDoc;
}

interface Suggestion {
  bulletId: string;
  before: string;
  after: string;
  why: string;
}

type SaveState = "saved" | "saving" | "error";

export function ResumeBuilder() {
  const { id } = useParams<{ id: string }>();
  const { fail } = useApp();
  const [meta, setMeta] = useState<Omit<DocFull, "content"> | null>(null);
  const [doc, setDoc] = useState<ResumeDoc | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let live = true;
    api<{ doc: DocFull }>(`/api/resume-docs/${id}`)
      .then(({ doc: d }) => {
        if (!live) return;
        const { content, ...rest } = d;
        setMeta(rest);
        setDoc(content);
      })
      .catch((e) => {
        if (!live) return;
        setMissing(true);
        fail(e);
      });
    return () => {
      live = false;
    };
  }, [id, fail]);

  if (missing) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-lg font-semibold">Resume not found</h1>
        <Link href="/resume" className="mt-3 inline-block text-[13px] font-medium underline underline-offset-2">
          Back to your resumes
        </Link>
      </div>
    );
  }
  if (!meta || !doc) {
    return (
      <div className="grid gap-4 px-4 pt-5 md:px-6 lg:grid-cols-2" aria-busy>
        <div className="h-[60vh] animate-pulse rounded-xl bg-surface-2/70" />
        <div className="hidden h-[60vh] animate-pulse rounded-xl bg-surface-2/70 lg:block" />
      </div>
    );
  }
  return <Editor key={meta.id} meta={meta} setMeta={setMeta} initial={doc} />;
}

// ---------------------------------------------------------------------------

function Editor({
  meta,
  setMeta,
  initial,
}: {
  meta: Omit<DocFull, "content">;
  setMeta: (m: Omit<DocFull, "content">) => void;
  initial: ResumeDoc;
}) {
  const { posts, profile, fail, notify, applyWithResume, savedFromFeed } = useApp();
  const [doc, setDoc] = useState(initial);
  const [save, setSave] = useState<SaveState>("saved");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [title, setTitle] = useState(meta.title);
  const first = useRef(true);
  const post = meta.postId ? posts.find((p) => p.id === meta.postId) : undefined;

  // Save a moment after the last change.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSave("saving");
    const t = setTimeout(() => {
      api(`/api/resume-docs/${meta.id}`, { method: "PUT", body: { content: doc } }).then(
        () => setSave("saved"),
        (e) => {
          setSave("error");
          fail(e);
        },
      );
    }, 700);
    return () => clearTimeout(t);
  }, [doc, meta.id, fail]);

  // Warn before leaving with an unsaved change.
  useEffect(() => {
    if (save !== "saving") return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [save]);

  const change = useCallback((fn: (d: ResumeDoc) => void) => {
    setDoc((d) => {
      const n = structuredClone(d);
      fn(n);
      return n;
    });
  }, []);

  const saveTitle = async () => {
    const t = title.trim();
    if (!t || t === meta.title) return setTitle(meta.title);
    try {
      await api(`/api/resume-docs/${meta.id}`, { method: "PUT", body: { title: t } });
      setMeta({ ...meta, title: t });
    } catch (e) {
      fail(e);
    }
  };

  const makeMain = async () => {
    try {
      await api(`/api/resume-docs/${meta.id}`, { method: "PUT", body: { isBase: true } });
      setMeta({ ...meta, isBase: true });
      notify("This is now your main resume", "New tailored versions start from it.");
    } catch (e) {
      fail(e);
    }
  };

  const fileBase = (doc.header.name || "resume").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_") + (post ? `_${post.company.replace(/[^\w]+/g, "")}` : "");

  const downloadTex = () => {
    const blob = new Blob([toLatex(doc)], { type: "application/x-tex" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileBase}.tex`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Downloaded .tex file", "Open it in Overleaf (New project → Upload project) to edit it as LaTeX.");
  };

  const downloadPdf = () => {
    const before = document.title;
    document.title = fileBase; // The browser uses the page title as the PDF's file name.
    window.print();
    document.title = before;
  };

  const linked = post ? savedFromFeed.get(post.id) : undefined;
  const sentThis = !!linked && linked.resume_doc_id === meta.id;

  return (
    <div className="flex min-h-[calc(100dvh-var(--chrome))] flex-col print:block">
      {/* Toolbar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-line bg-panel/95 px-4 py-2.5 backdrop-blur md:px-6 print:hidden">
        <Link href="/resume" aria-label="Back to resumes" className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
          <ArrowLeft className="size-4" />
        </Link>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => void saveTitle()}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          aria-label="Resume name"
          className="h-8 min-w-0 flex-1 rounded-md bg-transparent px-1.5 text-[15px] font-semibold outline-none hover:bg-surface-2 focus:bg-surface-2 sm:max-w-xs"
        />
        {meta.isBase ? (
          <span className="hidden rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted sm:inline">Main</span>
        ) : (
          <button type="button" onClick={() => void makeMain()} title="Make this the main resume" className="hidden size-8 items-center justify-center rounded-lg text-subtle hover:bg-surface-2 hover:text-fg sm:flex">
            <Star className="size-4" />
          </button>
        )}
        <span className={cx("flex items-center gap-1 text-[12px]", save === "error" ? "text-rose-700" : "text-subtle")} aria-live="polite">
          {save === "saving" ? <Loader2 className="size-3 animate-spin" /> : save === "saved" ? <Check className="size-3" /> : null}
          {save === "saving" ? "Saving" : save === "saved" ? "Saved" : "Not saved"}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={downloadTex} title="Download as LaTeX (.tex) for Overleaf">
            <FileCode2 className="size-3.5" />
            <span className="hidden sm:inline">.tex</span>
          </Button>
          <Button size="sm" onClick={downloadPdf}>
            <Download className="size-3.5" /> PDF
          </Button>
          {post && (
            <Button size="sm" variant="primary" disabled={sentThis} onClick={() => void applyWithResume(post, meta.id)} title="Mark the job applied and record that you sent this resume">
              {sentThis ? <Check className="size-3.5" /> : <Send className="size-3.5" />}
              <span className="hidden sm:inline">{sentThis ? "Sent with this resume" : "I applied with this"}</span>
              <span className="sm:hidden">{sentThis ? "Sent" : "Applied"}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Phone: switch between editing and the preview */}
      <div className="flex gap-1 border-b border-line px-4 py-2 lg:hidden print:hidden">
        {(["edit", "preview"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={cx("h-8 flex-1 rounded-lg text-[13px] font-medium", view === v ? "bg-select text-select-fg" : "text-muted")}
          >
            {v === "edit" ? "Edit" : "Preview"}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] print:block">
        <div className={cx("scroll-thin min-w-0 px-4 pb-16 pt-4 md:px-6 lg:h-[calc(100dvh-var(--chrome)-53px)] lg:overflow-y-auto print:hidden", view === "preview" && "hidden lg:block")}>
          {post && profile && <TailorPanel post={post} doc={doc} docId={meta.id} onChange={setDoc} />}
          {meta.postId && !post && (
            <p className="mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-muted">This resume was made for a job that is no longer in the feed.</p>
          )}
          <EditorFields doc={doc} change={change} />
        </div>
        <div className={cx("min-w-0 border-line bg-surface-2/50 lg:h-[calc(100dvh-var(--chrome)-53px)] lg:overflow-y-auto lg:border-l print:block print:h-auto print:overflow-visible print:border-0 print:bg-transparent", view === "edit" && "hidden lg:block")}>
          <div className="p-3 md:p-6 print:p-0">
            <ResumePreview doc={doc} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tailoring

type Answer = "used" | "know" | "not_yet";

function TailorPanel({ post, doc, docId, onChange }: { post: NonNullable<ReturnType<typeof useApp>["posts"][number]>; doc: ResumeDoc; docId: string; onChange: (d: ResumeDoc) => void }) {
  const { profile, reloadSession, fail, notify } = useApp();
  const req = useMemo(() => post.requirements ?? extractRequirements(post), [post]);
  const score = useCallback(
    (d: ResumeDoc): MatchBreakdown => scoreMatch(req, { ...matchProfileOf(profile!), skills: docSkills(d) }),
    [req, profile],
  );
  const match = useMemo(() => score(doc), [score, doc]);
  const [start] = useState(() => match.score);
  const [answered, setAnswered] = useState<Record<string, Answer>>({});
  const [busy, setBusy] = useState("");
  const [suggest, setSuggest] = useState<{ state: "idle" | "loading" | "done"; items: Suggestion[]; note: string }>({ state: "idle", items: [], note: "" });

  const learning = new Set(profile?.learning.map((s) => s.toLowerCase()));
  const keywords = [
    ...match.missing.map((s) => ({ skill: s, must: true })),
    ...match.niceMissing.map((s) => ({ skill: s, must: false })),
  ].filter((k) => !answered[k.skill] && !learning.has(k.skill.toLowerCase()));

  const answer = async (skill: string, a: Answer) => {
    setBusy(skill);
    try {
      await api("/api/skills", { body: { skill, answer: a } });
      setAnswered((x) => ({ ...x, [skill]: a }));
      if (a === "not_yet") notify(`${skill} added to Learn next`, "It stays off your resume. Find it on your profile.");
      else {
        onChange(addSkillsToDoc(doc, [skill]));
        notify(`Added ${skill}`, a === "used" ? "Also mention where you used it in one of your bullets." : "It's in your skills section and on your profile.");
      }
      void reloadSession();
    } catch (e) {
      fail(e);
    } finally {
      setBusy("");
    }
  };

  const askAi = async () => {
    setSuggest({ state: "loading", items: [], note: "" });
    try {
      const r = await api<{ suggestions: Suggestion[]; ai: boolean; limited?: boolean }>(`/api/resume-docs/${docId}/suggest`, { body: { postId: post.id } });
      const note = !r.ai
        ? "AI suggestions aren't switched on yet. The keyword checklist above still works."
        : r.limited
          ? "You've used today's AI suggestions. Try again tomorrow."
          : r.suggestions.length === 0
            ? "Your bullets already read well for this job."
            : "";
      setSuggest({ state: "done", items: r.suggestions, note });
    } catch (e) {
      fail(e);
      setSuggest({ state: "idle", items: [], note: "" });
    }
  };

  const accept = (s: Suggestion) => {
    onChange(replaceBullet(doc, s.bulletId, s.after));
    setSuggest((x) => ({ ...x, items: x.items.filter((i) => i.bulletId !== s.bulletId) }));
  };

  const gain = match.score - start;

  return (
    <div className="mb-5 rounded-2xl border border-accent/30 bg-accent/[0.04] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted">Tailoring for</p>
          <p className="truncate text-[14.5px] font-semibold">
            {post.company}
            {post.role && <span className="font-normal text-muted"> · {post.role}</span>}
          </p>
        </div>
        <div className="text-right">
          <MatchBadge match={match} />
          <p className="mt-1 text-[11.5px] tabular-nums text-muted">
            {gain > 0 ? (
              <>
                {start}% → <span className="font-semibold text-emerald-700">{match.score}%</span>
              </>
            ) : (
              "Resume match"
            )}
          </p>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${match.score}%` }} />
      </div>

      {keywords.length > 0 ? (
        <div className="mt-4">
          <p className="text-[13px] font-medium">Keywords this job wants that your resume doesn&apos;t show</p>
          <p className="text-[12px] text-subtle">Be honest: only add what you could explain in an interview.</p>
          <ul className="mt-2.5 flex flex-col gap-1.5">
            {keywords.map((k) => (
              <li key={k.skill} className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2">
                <span className="min-w-0 flex-1 text-[13.5px] font-medium">
                  {k.skill}
                  {!k.must && <span className="ml-1.5 text-[11px] font-normal text-subtle">nice to have</span>}
                </span>
                <div className="flex gap-1">
                  <AnswerButton disabled={busy === k.skill} onClick={() => void answer(k.skill, "used")}>
                    I&apos;ve used it
                  </AnswerButton>
                  <AnswerButton disabled={busy === k.skill} onClick={() => void answer(k.skill, "know")}>
                    Know it
                  </AnswerButton>
                  <AnswerButton disabled={busy === k.skill} muted onClick={() => void answer(k.skill, "not_yet")}>
                    Not yet
                  </AnswerButton>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-3 flex items-center gap-1.5 text-[13px] text-emerald-800">
          <Check className="size-4" /> {match.limited ? "This post doesn't list skills. Polish your bullets below." : "Your resume covers every skill this job lists."}
        </p>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-medium">Reword your bullets for this job</p>
          <Button size="sm" disabled={suggest.state === "loading"} onClick={() => void askAi()}>
            {suggest.state === "loading" ? <Loader2 className="size-3.5 animate-spin" /> : <Wand2 className="size-3.5" />}
            {suggest.state === "loading" ? "Thinking…" : suggest.state === "done" ? "Suggest again" : "Suggest rewrites"}
          </Button>
        </div>
        {suggest.note && <p className="mt-2 text-[12.5px] text-muted">{suggest.note}</p>}
        {suggest.items.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {suggest.items.map((s) => (
              <li key={s.bulletId} className="rounded-lg border border-line bg-surface p-3">
                <p className="text-[12.5px] text-subtle line-through decoration-line-strong">{s.before}</p>
                <p className="mt-1.5 text-[13.5px] leading-5">{s.after}</p>
                {s.why && (
                  <p className="mt-1.5 flex items-start gap-1 text-[11.5px] text-muted">
                    <Sparkles className="mt-px size-3 shrink-0" /> {s.why}
                  </p>
                )}
                <div className="mt-2 flex gap-1.5">
                  <Button size="sm" variant="primary" onClick={() => accept(s)}>
                    <Check className="size-3.5" /> Use this
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSuggest((x) => ({ ...x, items: x.items.filter((i) => i.bulletId !== s.bulletId) }))}>
                    <X className="size-3.5" /> Skip
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function AnswerButton({ children, muted, ...props }: { children: ReactNode; muted?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "h-7 rounded-md border px-2 text-[12px] font-medium transition-colors disabled:opacity-50",
        muted ? "border-transparent text-muted hover:bg-surface-2 hover:text-fg" : "border-line bg-panel hover:border-line-strong",
      )}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Editor

const LABELS: Record<SectionKind, { heading: string; subheading: string; meta: string; location: boolean; placeholder: string }> = {
  experience: { heading: "Role", subheading: "Company", meta: "Dates", location: true, placeholder: "What you did and its result, e.g. Cut API latency by 30% by adding Redis caching" },
  projects: { heading: "Project", subheading: "Tech used", meta: "Dates or link", location: false, placeholder: "What it does, how you built it, and the result" },
  education: { heading: "College / school", subheading: "Degree · score", meta: "Years", location: true, placeholder: "Coursework, honours (optional)" },
  skills: { heading: "Group", subheading: "", meta: "", location: false, placeholder: "" },
  achievements: { heading: "Title (optional)", subheading: "", meta: "", location: false, placeholder: "e.g. Solved 600+ problems on LeetCode (top 5%)" },
  custom: { heading: "Title", subheading: "Subtitle", meta: "Dates", location: false, placeholder: "Details" },
};

function EditorFields({ doc, change }: { doc: ResumeDoc; change: (fn: (d: ResumeDoc) => void) => void }) {
  const [adding, setAdding] = useState(false);
  const h = doc.header;
  return (
    <div className="flex flex-col gap-4">
      <Card title="Header">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <In label="Full name" value={h.name} onChange={(v) => change((d) => void (d.header.name = v))} />
          <In label="Headline" value={h.title} placeholder="Backend Engineer · Java, Spring Boot" onChange={(v) => change((d) => void (d.header.title = v))} />
          <In label="Email" value={h.email} onChange={(v) => change((d) => void (d.header.email = v))} />
          <In label="Phone" value={h.phone} onChange={(v) => change((d) => void (d.header.phone = v))} />
          <In label="City" value={h.location} onChange={(v) => change((d) => void (d.header.location = v))} />
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {h.links.map((l, i) => (
            <div key={i} className="flex items-end gap-2">
              <In className="w-28 shrink-0" label="Label" value={l.label} onChange={(v) => change((d) => void (d.header.links[i].label = v))} />
              <In className="min-w-0 flex-1" label="URL" value={l.url} placeholder="https://" onChange={(v) => change((d) => void (d.header.links[i].url = v))} />
              <IconBtn label="Remove link" onClick={() => change((d) => void d.header.links.splice(i, 1))}>
                <X className="size-4" />
              </IconBtn>
            </div>
          ))}
          {h.links.length < 6 && (
            <AddLink onClick={() => change((d) => void d.header.links.push({ label: "", url: "" }))}>Add link (LinkedIn, GitHub, portfolio)</AddLink>
          )}
        </div>
      </Card>

      <Card title="Summary" hint="2–3 lines: who you are and what you're good at. Optional for freshers.">
        <Area value={doc.summary} rows={3} onChange={(v) => change((d) => void (d.summary = v))} placeholder="Backend engineer with 3 years building Java microservices…" />
      </Card>

      {doc.sections.map((s, si) => (
        <SectionEditor key={s.id} section={s} index={si} count={doc.sections.length} change={change} />
      ))}

      <div className="relative">
        <button
          type="button"
          onClick={() => setAdding((a) => !a)}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong text-[13px] font-medium text-muted hover:border-fg/40 hover:text-fg"
        >
          <Plus className="size-4" /> Add section
        </button>
        {adding && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(Object.keys(SECTION_TITLES) as SectionKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  change((d) => void d.sections.push(emptySection(k)));
                  setAdding(false);
                }}
                className="h-8 rounded-full border border-line bg-surface px-3 text-[12.5px] hover:border-line-strong"
              >
                {k === "custom" ? "Other" : SECTION_TITLES[k]}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SectionEditor({ section, index, count, change }: { section: ResumeSection; index: number; count: number; change: (fn: (d: ResumeDoc) => void) => void }) {
  const L = LABELS[section.kind];
  const at = (d: ResumeDoc) => d.sections[index];
  const moveSection = (dir: -1 | 1) =>
    change((d) => {
      const [s] = d.sections.splice(index, 1);
      d.sections.splice(index + dir, 0, s);
    });

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center gap-1">
        <input
          value={section.title}
          onChange={(e) => change((d) => void (at(d).title = e.target.value))}
          aria-label="Section title"
          className="h-8 min-w-0 flex-1 rounded-md bg-transparent px-1 text-[14.5px] font-semibold outline-none hover:bg-surface-2 focus:bg-surface-2"
        />
        <IconBtn label="Move section up" disabled={index === 0} onClick={() => moveSection(-1)}>
          <ArrowUp className="size-4" />
        </IconBtn>
        <IconBtn label="Move section down" disabled={index === count - 1} onClick={() => moveSection(1)}>
          <ArrowDown className="size-4" />
        </IconBtn>
        <IconBtn label={`Delete ${section.title}`} danger onClick={() => window.confirm(`Delete the "${section.title}" section?`) && change((d) => void d.sections.splice(index, 1))}>
          <Trash2 className="size-4" />
        </IconBtn>
      </div>

      <div className="mt-2 flex flex-col gap-3">
        {section.items.map((it, ii) => (
          <ItemEditor key={it.id} kind={section.kind} item={it} labels={L} canRemove={section.items.length > 1} sectionIndex={index} itemIndex={ii} change={change} />
        ))}
      </div>
      <AddLink className="mt-3" onClick={() => change((d) => void at(d).items.push(emptyItem(section.kind)))}>
        {section.kind === "skills" ? "Add skill group" : section.kind === "experience" ? "Add role" : section.kind === "projects" ? "Add project" : section.kind === "education" ? "Add education" : "Add entry"}
      </AddLink>
    </section>
  );
}

function ItemEditor({
  kind,
  item,
  labels: L,
  canRemove,
  sectionIndex,
  itemIndex,
  change,
}: {
  kind: SectionKind;
  item: ResumeItem;
  labels: (typeof LABELS)[SectionKind];
  canRemove: boolean;
  sectionIndex: number;
  itemIndex: number;
  change: (fn: (d: ResumeDoc) => void) => void;
}) {
  const at = (d: ResumeDoc) => d.sections[sectionIndex].items[itemIndex];
  const remove = () => change((d) => void d.sections[sectionIndex].items.splice(itemIndex, 1));

  if (kind === "skills") {
    return (
      <div className="flex items-end gap-2">
        <In className="w-32 shrink-0" label="Group" value={item.heading} placeholder="Languages" onChange={(v) => change((d) => void (at(d).heading = v))} />
        <In className="min-w-0 flex-1" label="Skills, separated by commas" value={item.text} placeholder="Java, Python, SQL" onChange={(v) => change((d) => void (at(d).text = v))} />
        {canRemove && (
          <IconBtn label="Remove group" onClick={remove}>
            <X className="size-4" />
          </IconBtn>
        )}
      </div>
    );
  }

  const simple = kind === "achievements";
  return (
    <div className="rounded-xl border border-line bg-panel/60 p-3">
      {!simple && (
        <div className="grid gap-2 sm:grid-cols-2">
          <In label={L.heading} value={item.heading} onChange={(v) => change((d) => void (at(d).heading = v))} />
          {L.subheading && <In label={L.subheading} value={item.subheading} onChange={(v) => change((d) => void (at(d).subheading = v))} />}
          {L.meta && <In label={L.meta} value={item.meta} placeholder={kind === "experience" ? "Jan 2023 – Present" : ""} onChange={(v) => change((d) => void (at(d).meta = v))} />}
          {L.location && <In label="Location" value={item.location} onChange={(v) => change((d) => void (at(d).location = v))} />}
        </div>
      )}
      <div className={cx("flex flex-col gap-1.5", !simple && "mt-2.5")}>
        {item.bullets.map((b, bi) => (
          <div key={b.id} className="flex items-start gap-1.5">
            <span className="mt-[11px] size-1 shrink-0 rounded-full bg-muted" />
            <Area
              value={b.text}
              rows={1}
              placeholder={L.placeholder}
              aria-label={`Bullet ${bi + 1}`}
              onChange={(v) => change((d) => void (at(d).bullets[bi].text = v))}
              onEnter={() =>
                change((d) => {
                  at(d).bullets.splice(bi + 1, 0, { id: rid("b"), text: "" });
                })
              }
            />
            <IconBtn label="Remove bullet" onClick={() => change((d) => void at(d).bullets.splice(bi, 1))}>
              <X className="size-3.5" />
            </IconBtn>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <AddLink onClick={() => change((d) => void at(d).bullets.push({ id: rid("b"), text: "" }))}>Add bullet</AddLink>
        {canRemove && (
          <button type="button" onClick={remove} className="text-[12px] text-subtle hover:text-rose-700">
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-[14.5px] font-semibold">{title}</h2>
      {hint && <p className="text-[12px] text-subtle">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function In({ label, value, onChange, placeholder, className }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <label className={cx("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-[11.5px] font-medium text-muted">{label}</span>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cx(inputClass, "h-9 text-[13.5px]")} />
    </label>
  );
}

function Area({
  value,
  onChange,
  rows,
  placeholder,
  onEnter,
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  rows: number;
  placeholder?: string;
  onEnter?: () => void;
  "aria-label"?: string;
}) {
  return (
    <textarea
      {...rest}
      value={value}
      rows={rows}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, onEnter ? " " : "\n"))}
      onKeyDown={(e) => {
        if (onEnter && e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          onEnter();
          // Focus the new bullet once it renders.
          const box = (e.target as HTMLElement).closest(".flex-col");
          setTimeout(() => {
            const areas = box?.querySelectorAll("textarea");
            const i = areas ? [...areas].indexOf(e.target as HTMLTextAreaElement) : -1;
            (areas?.[i + 1] as HTMLTextAreaElement | undefined)?.focus();
          }, 0);
        }
      }}
      className={cx(inputClass, "field-sizing-content min-h-9 w-full resize-none py-2 text-[13.5px] leading-5")}
    />
  );
}

function IconBtn({ label, onClick, children, disabled, danger }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "flex size-8 shrink-0 items-center justify-center rounded-lg text-subtle transition-colors disabled:opacity-30",
        danger ? "hover:bg-rose-50 hover:text-rose-700" : "hover:bg-surface-2 hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}

function AddLink({ children, onClick, className }: { children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cx("inline-flex items-center gap-1 text-[12.5px] font-medium text-muted hover:text-fg", className)}>
      <Plus className="size-3.5" /> {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Preview: a classic one-column resume, the same layout as the LaTeX export.

export function ResumePreview({ doc }: { doc: ResumeDoc }) {
  const h = doc.header;
  const contact = [h.phone, h.email, h.location, ...h.links.filter((l) => l.url).map((l) => l.label || l.url)].filter(Boolean);
  return (
    <article id="resume-print" className="resume-paper mx-auto w-full max-w-[816px] bg-white px-[6%] py-[5%] text-[#111] shadow-[0_1px_3px_rgba(0,0,0,.08),0_8px_28px_rgba(0,0,0,.08)]">
      <header className="text-center">
        <h1 className="text-[1.9em] leading-tight [font-variant:small-caps]">{h.name || "Your Name"}</h1>
        {h.title && <p className="mt-0.5 text-[1.02em]">{h.title}</p>}
        {contact.length > 0 && (
          <p className="mt-1 text-[.85em]">
            {contact.map((c, i) => (
              <span key={i}>
                {i > 0 && <span className="px-1.5">|</span>}
                {c}
              </span>
            ))}
          </p>
        )}
      </header>
      {doc.summary.trim() && (
        <PreviewSection title="Summary">
          <p className="text-[.92em] leading-snug">{doc.summary}</p>
        </PreviewSection>
      )}
      {doc.sections.map((s) => {
        const items = s.items.filter((it) => it.heading || it.text || it.subheading || it.bullets.some((b) => b.text.trim()));
        if (!items.length) return null;
        return (
          <PreviewSection key={s.id} title={s.title}>
            {s.kind === "skills" ? (
              <ul className="text-[.92em] leading-snug">
                {items.map((it) => (
                  <li key={it.id}>
                    {it.heading && <b>{it.heading}: </b>}
                    {it.text}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col gap-[.5em]">
                {items.map((it) => {
                  const bullets = it.bullets.filter((b) => b.text.trim());
                  return (
                    <div key={it.id} className="text-[.92em] leading-snug">
                      {(it.heading || it.meta) && (
                        <div className="flex justify-between gap-3">
                          <b>{it.heading}</b>
                          <span className="shrink-0">{it.meta}</span>
                        </div>
                      )}
                      {(it.subheading || it.location) && (
                        <div className="flex justify-between gap-3 italic">
                          <span>{it.subheading}</span>
                          <span className="shrink-0">{it.location}</span>
                        </div>
                      )}
                      {bullets.length > 0 && (
                        <ul className="mt-[.15em] list-disc pl-[1.3em]">
                          {bullets.map((b) => (
                            <li key={b.id} className="pl-[.15em]">
                              {b.text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </PreviewSection>
        );
      })}
    </article>
  );
}

function PreviewSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-[.9em]">
      <h2 className="mb-[.35em] border-b border-[#111] pb-[.1em] text-[1.12em] [font-variant:small-caps]">{title}</h2>
      {children}
    </section>
  );
}
