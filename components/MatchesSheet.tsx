"use client";

/** Admin: the members who fit a post best, with a way to nudge them to apply. */
import { Bell, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { FeedPost } from "@/lib/feed";
import type { MatchBreakdown } from "@/lib/match";
import { STATUS_LABEL, type Status } from "@/lib/types";
import { useApp } from "./AppShell";
import { MatchBadge } from "./Match";
import { Button, Sheet, cx } from "./ui";

interface MemberMatch {
  memberId: string;
  name: string;
  email: string;
  breakdown: MatchBreakdown;
  status: string;
}

export function MatchesSheet({ post, onClose }: { post: FeedPost | null; onClose: () => void }) {
  const { fail, notify } = useApp();
  const [list, setList] = useState<MemberMatch[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [loadedFor, setLoadedFor] = useState("");

  const id = post?.id ?? "";
  if (id !== loadedFor) {
    setLoadedFor(id);
    setList(null);
    setPicked(new Set());
  }

  useEffect(() => {
    if (!id) return;
    let live = true;
    api<{ matches: MemberMatch[] }>(`/api/posts/${id}/matches`)
      .then((r) => {
        if (!live) return;
        setList(r.matches);
        // Preselect good fits who haven't acted on it yet.
        setPicked(new Set(r.matches.filter((m) => m.breakdown.score >= 60 && !m.status).map((m) => m.memberId)));
      })
      .catch(fail);
    return () => {
      live = false;
    };
  }, [id, fail]);

  const toggle = (mid: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(mid)) n.delete(mid);
      else n.add(mid);
      return n;
    });

  const nudge = async () => {
    if (!post) return;
    setBusy(true);
    try {
      const r = await api<{ sent: number }>(`/api/posts/${post.id}/nudge`, { body: { memberIds: [...picked] } });
      notify(`Nudged ${r.sent} ${r.sent === 1 ? "member" : "members"}`, `They'll see "${post.company} could be a good fit for you".`);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={!!post}
      onClose={onClose}
      title={post ? `Best fits for ${post.company}` : ""}
      subtitle={post?.role || undefined}
      footer={
        <div className="flex w-full items-center gap-2">
          <span className="text-[12.5px] text-muted">{picked.size} selected</span>
          <Button className="ml-auto" variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" disabled={!picked.size || busy} onClick={() => void nudge()}>
            <Bell className="size-4" /> {busy ? "Sending…" : `Nudge ${picked.size || ""}`.trim()}
          </Button>
        </div>
      }
    >
      <p className="text-[13px] text-muted">Members ranked by skills, experience, city and target role. Members who already saved or applied are marked.</p>
      {list === null ? (
        <div className="mt-4 h-32 animate-pulse rounded-xl bg-surface-2/60" />
      ) : list.length === 0 ? (
        <p className="mt-6 text-center text-[13px] text-muted">No members have finished their profile yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {list.map((m) => {
            const on = picked.has(m.memberId);
            return (
              <li key={m.memberId}>
                <label className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 hover:bg-surface-2/50">
                  <input type="checkbox" checked={on} onChange={() => toggle(m.memberId)} className="size-4 accent-[var(--color-accent)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">{m.name || m.email}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {m.breakdown.missing.length ? `Missing: ${m.breakdown.missing.slice(0, 4).join(", ")}` : m.breakdown.limited ? "Post lists no skills" : "Has every listed skill"}
                    </span>
                  </span>
                  {m.status && (
                    <span className={cx("hidden items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 sm:inline-flex")}>
                      <Check className="size-3" /> {STATUS_LABEL[m.status as Status] ?? m.status}
                    </span>
                  )}
                  <MatchBadge match={m.breakdown} />
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
