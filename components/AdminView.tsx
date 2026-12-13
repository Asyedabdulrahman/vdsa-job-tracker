"use client";

import { ArrowUpRight, Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { inRange, matchesPost, timeAgo, type FeedPost, type FeedRange } from "@/lib/feed";
import { isSafeHttpUrl } from "@/lib/jobs";
import type { NewJob } from "@/lib/store";
import { useApp } from "./AppShell";
import { FeedFilters, useNow } from "./Feed";
import { ImportSheet } from "./ImportSheet";
import { MatchesSheet } from "./MatchesSheet";
import { AdminImpact } from "./AdminImpact";
import { AdminMembers } from "./AdminMembers";
import { PostSheet } from "./PostSheet";
import { Button, cx, inputClass } from "./ui";

type AdminTab = "jobs" | "impact" | "members";

export function AdminView() {
  const [tab, setTab] = useState<AdminTab>("jobs");
  const [posting, setPosting] = useState(false);
  return (
    <section className="px-4 pb-8 pt-4 md:px-6 md:pt-5">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em]">Admin</h1>
        <p className="text-[13px] text-muted">Post jobs, see whether members are applying, and manage who can join.</p>
        {tab === "jobs" && (
          <div className="ml-auto">
            <Button size="sm" variant="primary" onClick={() => setPosting(true)}>
              <Plus className="size-3.5" />
              Post jobs
            </Button>
          </div>
        )}
      </header>
      <div role="tablist" className="mt-3 flex gap-5 border-b border-line">
        {(
          [
            ["jobs", "Jobs"],
            ["impact", "Impact"],
            ["members", "Member list"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cx("-mb-px h-10 border-b-2 text-[13.5px] font-medium", tab === id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg")}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "jobs" && <AdminJobs posting={posting} setPosting={setPosting} />}
      {tab === "impact" && <AdminImpact />}
      {tab === "members" && <AdminMembers />}
    </section>
  );
}

function AdminJobs({ posting, setPosting }: { posting: boolean; setPosting: (v: boolean) => void }) {
  const { posts, publishPosts, updatePost, deletePost } = useApp();
  const now = useNow();
  const [editing, setEditing] = useState<FeedPost | null>(null);
  const [matching, setMatching] = useState<FeedPost | null>(null);
  const [range, setRange] = useState<FeedRange>("recent");
  const [query, setQuery] = useState("");

  const at = useMemo(() => new Date(now), [now]);
  const visible = useMemo(() => posts.filter((p) => inRange(p, range, at) && matchesPost(p, query)), [posts, range, query, at]);
  const stats = useMemo(
    () => [
      { label: "Live in the feed", value: posts.length },
      { label: "Posted today", value: posts.filter((p) => inRange(p, "today", at)).length },
      { label: "Last 7 days", value: posts.filter((p) => inRange(p, "week", at)).length },
    ],
    [posts, at],
  );

  const publish = async (items: NewJob[]) => {
    await publishPosts(
      items.map(({ company, role, location, experience_required, salary_range, apply_link, jd }) => ({
        company,
        role,
        location,
        experience_required,
        salary_range,
        apply_link,
        jd,
      })),
    );
    setPosting(false);
  };

  return (
    <div>
      <dl className="mt-4 grid grid-cols-3 gap-2 sm:max-w-md">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-line bg-surface px-3 py-2.5 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
            <dt className="text-[11.5px] text-muted">{s.label}</dt>
            <dd className="text-[18px] font-semibold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 flex flex-col gap-2.5 md:flex-row md:items-center">
        <FeedFilters range={range} onChange={setRange} />
        <div className="relative md:ml-auto md:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search posts"
            aria-label="Search posts"
            className={cx(inputClass, "h-8 pl-8 pr-8 text-[13px] sm:text-[13px] [&::-webkit-search-cancel-button]:hidden")}
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-subtle hover:text-fg">
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-line-strong/70 px-4 py-10 text-center text-[13px] text-muted">
          {posts.length === 0 ? "Nothing posted yet. Use “Post jobs” to paste the first ones." : "No posts match these filters."}
        </div>
      ) : (
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-surface">
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_110px_240px] gap-3 border-b border-line bg-surface-2/60 px-3.5 py-2 text-[11.5px] font-medium text-muted md:grid">
            <span>Job</span>
            <span>Location</span>
            <span>Posted</span>
            <span className="text-right">Actions</span>
          </div>
          <ul className="divide-y divide-line">
            {visible.map((post) => (
              <PostRow key={post.id} post={post} now={now} onEdit={() => setEditing(post)} onMatches={() => setMatching(post)} onDelete={() => void deletePost(post)} />
            ))}
          </ul>
        </div>
      )}

      <MatchesSheet post={matching} onClose={() => setMatching(null)} />
      <ImportSheet mode="feed" open={posting} existing={posts} onClose={() => setPosting(false)} onAdd={(items) => void publish(items)} />
      <PostSheet
        post={editing}
        onClose={() => setEditing(null)}
        onSave={async (id, patch) => {
          await updatePost(id, patch);
          setEditing(null);
        }}
      />
    </div>
  );
}

function PostRow({ post, now, onEdit, onMatches, onDelete }: { post: FeedPost; now: number; onEdit: () => void; onMatches: () => void; onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 4000);
    return () => clearTimeout(t);
  }, [confirm]);
  const posted = now ? timeAgo(post.posted_at, new Date(now)) : "";

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3.5 py-2.5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_110px_240px]">
      <div className="min-w-0">
        <p className="flex items-center gap-1 text-[13.5px] font-semibold">
          <span className="truncate">{post.company}</span>
          {isSafeHttpUrl(post.apply_link) && (
            <a
              href={post.apply_link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={`Open apply link for ${post.company}`}
              className="shrink-0 rounded p-0.5 text-subtle hover:text-fg"
            >
              <ArrowUpRight className="size-3.5" />
            </a>
          )}
        </p>
        <p className="truncate text-[12.5px] text-muted">
          {post.role || "—"}
          <span className="md:hidden">
            {post.location && ` · ${post.location}`}
            {posted && ` · ${posted}`}
          </span>
        </p>
      </div>
      <span className="hidden truncate text-[12.5px] text-muted md:block">{post.location || "—"}</span>
      <span className="hidden text-[12.5px] tabular-nums text-muted md:block">{posted}</span>
      <div className="flex items-center justify-end gap-1">
        <Button size="sm" variant="ghost" onClick={onMatches} aria-label={`Best-fit members for ${post.company}`} title="Best-fit members">
          <Users className="size-3.5" />
          <span className="hidden lg:inline">Fits</span>
        </Button>
        <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${post.company}`}>
          <Pencil className="size-3.5" />
          <span className="hidden sm:inline">Edit</span>
        </Button>
        {confirm ? (
          <Button size="sm" variant="danger" onClick={onDelete}>
            <Trash2 className="size-3.5" />
            Confirm
          </Button>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            onClick={() => setConfirm(true)}
            aria-label={`Delete ${post.company}`}
          >
            <Trash2 className="size-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </Button>
        )}
      </div>
    </li>
  );
}
