"use client";

/**
 * Reach out: find members who can refer you or guide you, ask them, and answer requests sent
 * to you. Contact details appear only after a request is accepted.
 */
import { Building2, Check, ExternalLink, FileText, HandHeart, Mail, MessageCircle, Phone, Search, Send, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/feed";
import { HELP_TOPICS } from "@/lib/profile";
import { MAX_OPEN_REQUESTS, REQUEST_STATUS_LABEL, draftNote, sameCompany, type Helper, type ReachRequest, type RequestKind } from "@/lib/referrals";
import { useApp } from "./AppShell";
import { Button, Field, Sheet, cx, inputClass } from "./ui";

interface Requests {
  incoming: ReachRequest[];
  outgoing: ReachRequest[];
  openCount: number;
}

/** What the member is asking for, prefilled from a job when they came from one. */
export interface AskDraft {
  helper: Helper;
  kind: RequestKind;
  company: string;
  role: string;
  applyLink: string;
  postId: string;
  jobId: string;
  topic: string;
}

export function ReachOutView() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "requests" ? "requests" : "find";
  const [requests, setRequests] = useState<Requests | null>(null);
  const { fail } = useApp();

  const loadRequests = useCallback(async () => {
    try {
      setRequests(await api<Requests>("/api/referrals"));
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  useEffect(() => {
    // Load the member's requests on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRequests();
  }, [loadRequests]);

  const waiting = requests?.incoming.filter((r) => r.status === "pending").length ?? 0;
  const setTab = (t: "find" | "requests") => {
    const url = new URLSearchParams(params.toString());
    if (t === "requests") url.set("tab", "requests");
    else url.delete("tab");
    router.replace(`/reach-out${url.size ? `?${url}` : ""}`, { scroll: false });
  };

  return (
    <section className="mx-auto w-full min-w-0 max-w-5xl px-4 pb-10 pt-4 md:px-6 md:pt-5">
      <header>
        <h1 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.02em]">
          <HandHeart className="size-5 text-accent" /> Reach out
        </h1>
        <p className="text-[13px] text-muted">VDSA members who can refer you at their company, or guide you on interviews and your search.</p>
      </header>

      <div role="tablist" className="mt-4 flex gap-5 border-b border-line">
        {(
          [
            ["find", "Find people", 0],
            ["requests", "Requests", waiting],
          ] as const
        ).map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cx("-mb-px flex h-10 items-center gap-1.5 border-b-2 text-[13.5px] font-medium", tab === id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg")}
          >
            {label}
            {count > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px] tabular-nums text-white">{count}</span>}
          </button>
        ))}
      </div>

      {tab === "find" ? (
        <FindPeople initialCompany={params.get("company") ?? ""} openCount={requests?.openCount ?? 0} onSent={(r) => setRequests(r)} />
      ) : (
        <RequestsTab requests={requests} onChange={setRequests} />
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function FindPeople({ initialCompany, openCount, onSent }: { initialCompany: string; openCount: number; onSent: (r: Requests) => void }) {
  const { fail, posts, jobs, profile } = useApp();
  const params = useSearchParams();
  const [helpers, setHelpers] = useState<Helper[] | null>(null);
  const [q, setQ] = useState(initialCompany);
  const [topic, setTopic] = useState("");
  const [asking, setAsking] = useState<AskDraft | null>(null);

  useEffect(() => {
    let live = true;
    api<{ helpers: Helper[] }>("/api/helpers")
      .then((r) => live && setHelpers(r.helpers))
      .catch(fail);
    return () => {
      live = false;
    };
  }, [fail]);

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (helpers ?? [])
      .filter((h) => !topic || h.helpTopics.includes(topic))
      .filter(
        (h) =>
          !s ||
          h.canReferAt.some((c) => sameCompany(c, s) || c.toLowerCase().includes(s)) ||
          [h.name, h.headline, h.currentCompany, h.currentRole, ...h.helpTopics].some((x) => x.toLowerCase().includes(s)),
      );
  }, [helpers, q, topic]);

  const companies = useMemo(() => [...new Set((helpers ?? []).flatMap((h) => h.canReferAt))].sort((a, b) => a.localeCompare(b)).slice(0, 14), [helpers]);

  /** A job the member is looking at (from ?post= or their board) at this helper's company. */
  const ask = (helper: Helper, kind: RequestKind) => {
    const postId = params.get("for") ?? "";
    const post = posts.find((p) => p.id === postId && helper.canReferAt.some((c) => sameCompany(c, p.company)));
    const company = kind === "referral" ? (post?.company ?? helper.canReferAt.find((c) => q && sameCompany(c, q)) ?? helper.canReferAt[0] ?? "") : "";
    const job = kind === "referral" ? jobs.find((j) => (post ? j.source_post_id === post.id : sameCompany(j.company, company))) : undefined;
    setAsking({
      helper,
      kind,
      company,
      role: post?.role ?? job?.role ?? "",
      applyLink: post?.apply_link ?? job?.apply_link ?? "",
      postId: post?.id ?? job?.source_post_id ?? "",
      jobId: job?.id ?? "",
      topic: kind === "guidance" ? (topic || helper.helpTopics[0] || "") : "",
    });
  };

  return (
    <div className="mt-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Company, role or name" className={cx(inputClass, "h-10 pl-9")} />
        </label>
        <select value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Help with" className={cx(inputClass, "h-10 sm:w-52")}>
          <option value="">Any kind of help</option>
          {HELP_TOPICS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      {companies.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <span className="text-[12px] leading-7 text-subtle">Refers at:</span>
          {companies.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setQ(q === c ? "" : c)}
              aria-pressed={q === c}
              className={cx("h-7 rounded-full border px-2.5 text-[12.5px]", q === c ? "border-select-border bg-select text-select-fg" : "border-line bg-surface text-muted hover:text-fg")}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {openCount >= MAX_OPEN_REQUESTS && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900 ring-1 ring-amber-200">
          You have {MAX_OPEN_REQUESTS} requests waiting for a reply. Cancel one in Requests to send another.
        </p>
      )}

      {helpers === null ? (
        <div className="mt-4 grid gap-2.5 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-xl bg-surface-2/70" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="mx-auto mt-10 max-w-sm text-center">
          <UserRound className="mx-auto size-7 text-subtle" />
          <h2 className="mt-2 text-[15px] font-semibold">{helpers.length === 0 ? "No one is offering help yet" : "No one matches that"}</h2>
          <p className="mt-1 text-[13px] text-muted">
            {helpers.length === 0 ? "Be the first: add where you can refer, or what you can help with, on your profile." : "Try another company or topic."}
          </p>
          {helpers.length === 0 && (
            <Link href="/profile" className="mt-3 inline-flex h-9 items-center rounded-lg border border-line px-3 text-[13px] font-medium hover:bg-surface-2">
              Offer help
            </Link>
          )}
        </div>
      ) : (
        <ul className="mt-4 grid gap-2.5 md:grid-cols-2">
          {visible.map((h) => (
            <HelperCard key={h.id} helper={h} onAsk={(k) => ask(h, k)} blocked={openCount >= MAX_OPEN_REQUESTS} />
          ))}
        </ul>
      )}

      {profile && profile.canReferAt.length === 0 && profile.helpTopics.length === 0 && helpers && helpers.length > 0 && (
        <p className="mt-6 text-center text-[12.5px] text-muted">
          Working somewhere, or good at something?{" "}
          <Link href="/profile" className="font-medium text-fg underline decoration-line-strong underline-offset-2">
            Offer to help other members
          </Link>
        </p>
      )}

      <AskSheet draft={asking} onClose={() => setAsking(null)} onSent={onSent} />
    </div>
  );
}

function HelperCard({ helper: h, onAsk, blocked }: { helper: Helper; onAsk: (k: RequestKind) => void; blocked: boolean }) {
  const full = h.slotsLeft === 0;
  const work = [h.currentRole, h.currentCompany].filter(Boolean).join(" at ");
  return (
    <li className="flex flex-col rounded-xl border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[13px] font-semibold text-muted ring-1 ring-line">
          {h.name
            .split(/\s+/)
            .map((w) => w[0])
            .join("")
            .slice(0, 2)
            .toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold">{h.name}</p>
          <p className="truncate text-[12.5px] text-muted">
            {h.headline || work || "VDSA member"}
            {h.yearsExperience > 0 && ` · ${h.yearsExperience} yrs`}
          </p>
        </div>
        <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", full ? "bg-surface-2 text-subtle" : "bg-emerald-50 text-emerald-800")}>
          {full ? "Full this week" : `${h.slotsLeft} ${h.slotsLeft === 1 ? "slot" : "slots"} left`}
        </span>
      </div>
      {h.canReferAt.length > 0 && (
        <p className="mt-3 flex items-start gap-1.5 text-[12.5px]">
          <Building2 className="mt-0.5 size-3.5 shrink-0 text-subtle" />
          <span>
            <span className="text-muted">Can refer at </span>
            <span className="font-medium">{h.canReferAt.join(", ")}</span>
          </span>
        </p>
      )}
      {h.helpTopics.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {h.helpTopics.map((t) => (
            <span key={t} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11.5px] text-muted ring-1 ring-line">
              {t}
            </span>
          ))}
        </div>
      )}
      <div className="mt-auto flex gap-1.5 pt-3">
        {h.canReferAt.length > 0 && (
          <Button size="sm" variant="primary" disabled={full || blocked} onClick={() => onAsk("referral")}>
            <Send className="size-3.5" /> Ask for referral
          </Button>
        )}
        {h.helpTopics.length > 0 && (
          <Button size="sm" disabled={full || blocked} onClick={() => onAsk("guidance")}>
            <MessageCircle className="size-3.5" /> Ask for guidance
          </Button>
        )}
      </div>
    </li>
  );
}

function AskSheet({ draft, onClose, onSent }: { draft: AskDraft | null; onClose: () => void; onSent: (r: Requests) => void }) {
  const { fail, notify, profile, refreshJobs } = useApp();
  const [d, setD] = useState<AskDraft | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (draft !== d) {
    setD(draft);
    if (draft) setNote(draftNote(draft.kind, { name: draft.helper.name, company: draft.company, role: draft.role, topic: draft.topic }));
  }
  if (!d) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const set = <K extends keyof AskDraft>(k: K, v: AskDraft[K]) => setD({ ...d, [k]: v });
  const needsResume = d.kind === "referral" && !profile?.hasResume;

  const send = async () => {
    setBusy(true);
    try {
      const r = await api<Requests>("/api/referrals", {
        body: { referrerId: d.helper.id, kind: d.kind, company: d.company, role: d.role, applyLink: d.applyLink, topic: d.topic, note, postId: d.postId || undefined, jobId: d.jobId || undefined },
      });
      onSent(r);
      notify(`Request sent to ${d.helper.name}`, "You'll get a notification when they reply. Requests expire after 7 days.");
      void refreshJobs();
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={d.kind === "referral" ? `Ask ${d.helper.name} for a referral` : `Ask ${d.helper.name} for guidance`}
      subtitle={d.helper.headline || undefined}
      footer={
        <div className="flex w-full items-center gap-2">
          <Button className="ml-auto" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy || needsResume || note.trim().length < 20 || (d.kind === "referral" && !d.company)} onClick={() => void send()}>
            <Send className="size-4" /> {busy ? "Sending…" : "Send request"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {d.kind === "referral" ? (
          <>
            <Field label="Company">
              {(id) => (
                <select id={id} value={d.company} onChange={(e) => set("company", e.target.value)} className={cx(inputClass, "h-10")}>
                  {d.helper.canReferAt.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              )}
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Role">{(id) => <input id={id} value={d.role} onChange={(e) => set("role", e.target.value)} placeholder="e.g. SDE 2" className={cx(inputClass, "h-10")} />}</Field>
              <Field label="Job link (helps them refer you)">
                {(id) => <input id={id} value={d.applyLink} onChange={(e) => set("applyLink", e.target.value)} placeholder="https://careers…" className={cx(inputClass, "h-10")} />}
              </Field>
            </div>
            {needsResume ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900 ring-1 ring-amber-200">
                Referrers need your resume.{" "}
                <Link href="/resume" className="font-medium underline underline-offset-2">
                  Upload it first
                </Link>
                .
              </p>
            ) : (
              <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
                <FileText className="size-3.5" /> {d.helper.name.split(" ")[0]} will be able to open your uploaded resume.
              </p>
            )}
          </>
        ) : (
          <Field label="Topic">
            {(id) => (
              <select id={id} value={d.topic} onChange={(e) => set("topic", e.target.value)} className={cx(inputClass, "h-10")}>
                {d.helper.helpTopics.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            )}
          </Field>
        )}
        <Field label="Your note" hint="Keep it short and specific. Say why you fit.">
          {(id) => <textarea id={id} rows={5} value={note} onChange={(e) => setNote(e.target.value)} className={cx(inputClass, "resize-y py-2.5 leading-6")} />}
        </Field>
        <p className="text-[12px] leading-5 text-subtle">
          Your contact details are shared only if they accept. Please don&apos;t offer or ask for money for referrals: it breaks most companies&apos; rules.
        </p>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

function RequestsTab({ requests, onChange }: { requests: Requests | null; onChange: (r: Requests) => void }) {
  const { fail, notify } = useApp();
  const [busy, setBusy] = useState("");

  const act = async (r: ReachRequest, action: "accept" | "decline" | "referred" | "cancel") => {
    let note = "";
    if (action === "decline") note = window.prompt("Optional: a short reason or a tip for them", "") ?? "";
    setBusy(r.id);
    try {
      onChange(await api<Requests>(`/api/referrals/${r.id}`, { method: "PATCH", body: { action, note } }));
      notify(
        action === "accept"
          ? `Accepted. You can now contact ${r.other.name}.`
          : action === "referred"
            ? `Marked as referred. Thank you for helping ${r.other.name}!`
            : action === "decline"
              ? "Declined"
              : "Request cancelled",
      );
    } catch (e) {
      fail(e);
    } finally {
      setBusy("");
    }
  };

  if (!requests) return <div className="mt-4 h-40 animate-pulse rounded-xl bg-surface-2/70" />;
  const { incoming, outgoing } = requests;

  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-2">
      <div>
        <h2 className="text-[14px] font-semibold">Asked of you</h2>
        <p className="text-[12.5px] text-muted">Members asking you for a referral or guidance.</p>
        {incoming.length === 0 ? (
          <Empty>No requests yet. Members see you in Reach out once you add where you can refer or what you help with on your profile.</Empty>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {incoming.map((r) => (
              <RequestCard key={r.id} r={r} incoming busy={busy === r.id} onAct={(a) => void act(r, a)} />
            ))}
          </ul>
        )}
      </div>
      <div>
        <h2 className="text-[14px] font-semibold">Sent by you</h2>
        <p className="text-[12.5px] text-muted">Up to {MAX_OPEN_REQUESTS} can wait for a reply at a time.</p>
        {outgoing.length === 0 ? (
          <Empty>
            Nothing sent yet. Find someone who works at the company you&apos;re applying to.
          </Empty>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {outgoing.map((r) => (
              <RequestCard key={r.id} r={r} busy={busy === r.id} onAct={(a) => void act(r, a)} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const TONE: Record<ReachRequest["status"], string> = {
  pending: "bg-amber-50 text-amber-900 ring-amber-200",
  accepted: "bg-sky-50 text-sky-800 ring-sky-200",
  referred: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  declined: "bg-surface-2 text-muted ring-line",
  expired: "bg-surface-2 text-subtle ring-line",
  cancelled: "bg-surface-2 text-subtle ring-line",
};

function RequestCard({ r, incoming, busy, onAct }: { r: ReachRequest; incoming?: boolean; busy: boolean; onAct: (a: "accept" | "decline" | "referred" | "cancel") => void }) {
  const what = r.kind === "referral" ? `Referral · ${r.company}${r.role ? ` · ${r.role}` : ""}` : `Guidance${r.topic ? ` · ${r.topic}` : ""}`;
  const live = r.status === "pending" || r.status === "accepted";
  return (
    <li className="rounded-xl border border-line bg-surface p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold">{r.other.name}</p>
          <p className="truncate text-[12px] text-muted">{what}</p>
        </div>
        <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1", TONE[r.status])}>{REQUEST_STATUS_LABEL[r.status]}</span>
      </div>
      {r.note && <p className="mt-2 line-clamp-4 whitespace-pre-line text-[12.5px] leading-5 text-fg/85">{r.note}</p>}
      {r.responseNote && (
        <p className="mt-2 rounded-lg bg-surface-2/70 px-2.5 py-1.5 text-[12.5px] text-muted">
          <span className="font-medium text-fg">{incoming ? "You" : r.other.name.split(" ")[0]}:</span> {r.responseNote}
        </p>
      )}
      {r.contact && <ContactRow c={r.contact} />}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="mr-auto text-[11.5px] text-subtle">
          {timeAgo(r.createdAt)}
          {r.status === "pending" && ` · expires ${new Date(r.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
        </span>
        {incoming && r.hasResume && live && (
          <a href={`/api/referrals/${r.id}/resume`} target="_blank" rel="noopener" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-[12.5px] font-medium hover:bg-surface-2">
            <FileText className="size-3.5" /> Resume
          </a>
        )}
        {incoming && r.applyLink && live && (
          <a href={r.applyLink} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex h-8 items-center rounded-lg border border-line px-2.5 text-[12.5px] font-medium hover:bg-surface-2">
            Job link
          </a>
        )}
        {incoming && r.status === "pending" && (
          <>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAct("decline")}>
              <X className="size-3.5" /> Decline
            </Button>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => onAct("accept")}>
              <Check className="size-3.5" /> Accept
            </Button>
          </>
        )}
        {incoming && r.status === "accepted" && r.kind === "referral" && (
          <Button size="sm" variant="primary" disabled={busy} onClick={() => onAct("referred")}>
            <Check className="size-3.5" /> I referred them
          </Button>
        )}
        {!incoming && live && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAct("cancel")}>
            Cancel request
          </Button>
        )}
      </div>
    </li>
  );
}

function ContactRow({ c }: { c: NonNullable<ReachRequest["contact"]> }) {
  const link = "inline-flex h-7 items-center gap-1 rounded-full bg-surface-2 px-2.5 text-[12px] font-medium ring-1 ring-line hover:bg-nav-hover";
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {c.whatsapp && (
        <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className={cx(link, "bg-emerald-50 text-emerald-800 ring-emerald-200")}>
          <MessageCircle className="size-3.5" /> WhatsApp
        </a>
      )}
      {c.email && (
        <a href={`mailto:${c.email}`} className={link}>
          <Mail className="size-3.5" /> {c.email}
        </a>
      )}
      {c.phone && (
        <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className={link}>
          <Phone className="size-3.5" /> {c.phone}
        </a>
      )}
      {c.linkedin && (
        <a href={c.linkedin} target="_blank" rel="noopener noreferrer nofollow" className={link}>
          <ExternalLink className="size-3.5" /> LinkedIn
        </a>
      )}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 rounded-xl border border-dashed border-line-strong/80 px-4 py-5 text-[13px] text-muted">{children}</p>;
}
