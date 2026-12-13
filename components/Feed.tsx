"use client";

import { ArrowUpRight, Check, GripVertical, MapPin, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { memo, useMemo, useState, useSyncExternalStore, type DragEvent } from "react";
import { FEED_RANGES, POST_DRAG_TYPE, inRange, matchesPost, timeAgo, type FeedPost, type FeedRange } from "@/lib/feed";
import { isSafeHttpUrl } from "@/lib/jobs";
import { STATUS_LABEL, type Job } from "@/lib/types";
import { isNewPost } from "@/lib/useFeed";
import type { MatchBreakdown } from "@/lib/match";
import { useApp } from "./AppShell";
import { MatchBadge } from "./Match";
import { StatusDot, cx, inputClass } from "./ui";

const subscribeMinute = (cb: () => void) => {
  const t = setInterval(cb, 60_000);
  return () => clearInterval(t);
};
/** The current minute, read on the device (0 while rendering on the server). */
export function useNow(): number {
  return useSyncExternalStore(
    subscribeMinute,
    () => Math.floor(Date.now() / 60_000) * 60_000,
    () => 0,
  );
}

export function FeedFilters({ range, onChange, className }: { range: FeedRange; onChange: (r: FeedRange) => void; className?: string }) {
  return (
    <div role="group" aria-label="Posted" className={cx("flex flex-wrap gap-1", className)}>
      {FEED_RANGES.map((r) => (
        <button
          key={r.id}
          type="button"
          aria-pressed={range === r.id}
          onClick={() => onChange(r.id)}
          className={cx(
            "h-7 shrink-0 whitespace-nowrap rounded-full border px-2.5 text-[12px] font-medium transition-colors",
            range === r.id ? "border-select-border bg-select text-select-fg" : "border-line bg-surface text-muted hover:border-line-strong hover:text-fg",
          )}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

interface CardProps {
  post: FeedPost;
  saved: Job | undefined;
  isNew: boolean;
  match?: MatchBreakdown;
  now: number;
  draggable?: boolean;
  onSave: (post: FeedPost) => void;
  onOpenSaved: (job: Job) => void;
  /** Click on the card: show the full post (or the member's copy once saved). */
  onOpen: (post: FeedPost) => void;
}

export const FeedCard = memo(function FeedCard({ post, saved, isNew, match, now, draggable, onSave, onOpenSaved, onOpen }: CardProps) {
  const canDrag = draggable && !saved;
  const meta = [post.location, post.experience_required, post.salary_range].filter(Boolean);
  const onDragStart = (e: DragEvent) => {
    e.dataTransfer.effectAllowed = "copy";
    e.dataTransfer.setData(POST_DRAG_TYPE, post.id);
    e.dataTransfer.setData("text/plain", `${post.company} — ${post.role}`);
  };

  return (
    <article
      draggable={canDrag}
      onDragStart={canDrag ? onDragStart : undefined}
      onClick={() => onOpen(post)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onOpen(post);
        }
      }}
      tabIndex={0}
      aria-label={`${post.company}${post.role ? `, ${post.role}` : ""} — view details`}
      className={cx(
        "group min-w-0 cursor-pointer rounded-xl border border-line bg-surface p-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)] outline-none transition-[border-color,box-shadow]",
        "hover:border-line-strong hover:shadow-[0_6px_16px_-8px_rgba(16,24,40,0.18)] focus-visible:ring-2 focus-visible:ring-accent/25",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-[14px] font-semibold leading-5 tracking-tight">{post.company}</h3>
            {isNew && <span className="shrink-0 rounded-full bg-sky-100 px-1.5 text-[10.5px] font-semibold leading-[18px] text-sky-800">New</span>}
          </div>
          {post.role && <p className="line-clamp-2 text-[13px] leading-5 text-fg/80">{post.role}</p>}
        </div>
        {match && <MatchBadge match={match} className="mt-0.5" />}
        {canDrag && <GripVertical aria-hidden className="mt-0.5 hidden size-4 shrink-0 text-line-strong group-hover:text-subtle md:block" />}
      </div>

      {meta.length > 0 && (
        <p className="mt-1.5 flex min-w-0 items-center gap-1 text-[12px] text-muted">
          {post.location && <MapPin className="size-3 shrink-0" />}
          <span className="truncate">{meta.join(" · ")}</span>
        </p>
      )}

      <div className="mt-2.5 flex items-center gap-1.5">
        <span className="mr-auto text-[11.5px] tabular-nums text-subtle">{now ? timeAgo(post.posted_at, new Date(now)) : ""}</span>
        {isSafeHttpUrl(post.apply_link) && (
          <a
            href={post.apply_link}
            target="_blank"
            rel="noopener noreferrer nofollow"
            draggable={false}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Open apply link for ${post.company}`}
            title="Open apply link"
            className="inline-flex size-7 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-fg"
          >
            <ArrowUpRight className="size-4" />
          </a>
        )}
        {saved ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenSaved(saved);
            }}
            className="inline-flex h-7 items-center gap-1.5 rounded-full bg-surface-2 px-2.5 text-[12px] font-medium text-muted hover:text-fg"
            title="Open your copy on the board"
          >
            <StatusDot status={saved.status} />
            In {STATUS_LABEL[saved.status]}
            <Check className="size-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSave(post);
            }}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-select-border bg-select px-2.5 text-[12px] font-medium text-select-fg transition-colors hover:bg-select-hover"
          >
            <Plus className="size-3.5" />
            Save
          </button>
        )}
      </div>
    </article>
  );
});

/** The feed with its filters. Used on Home, beside the board, and as its own page. */
export function FeedPanel({
  limit,
  draggable,
  search,
  grid,
  hint,
  hideSaved,
  className,
}: {
  /** Show only the first N, with a "See all" link. */
  limit?: number;
  draggable?: boolean;
  search?: boolean;
  /** Cards in a responsive grid (the Feed page) instead of one column. */
  grid?: boolean;
  hint?: string;
  /** Leave out jobs the member already has on their board (used beside the board). */
  hideSaved?: boolean;
  className?: string;
}) {
  const { posts, savedFromFeed, matches, seenBefore, savePost, openJob, openPost } = useApp();
  const now = useNow();
  const [range, setRange] = useState<FeedRange>("recent");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const at = new Date(now);
    return posts.filter((p) => inRange(p, range, at) && matchesPost(p, query) && !(hideSaved && savedFromFeed.has(p.id)));
  }, [posts, range, query, now, hideSaved, savedFromFeed]);
  const shown = limit ? visible.slice(0, limit) : visible;

  return (
    <section aria-label="Job feed" className={cx("flex min-w-0 flex-col", className)}>
      <div className={cx("flex flex-col gap-2.5", grid && "md:flex-row md:items-center")}>
        <FeedFilters range={range} onChange={setRange} />
        {search && (
          <div className={cx("relative", grid && "md:ml-auto md:w-64")}>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search company, role, city"
              aria-label="Search the job feed"
              className={cx(inputClass, "h-8 pl-8 pr-8 text-[13px] sm:text-[13px] [&::-webkit-search-cancel-button]:hidden")}
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-subtle hover:text-fg">
                <X className="size-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
      {hint && <p className="mt-2 text-[12px] text-subtle">{hint}</p>}

      {shown.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-line-strong/70 px-4 py-8 text-center text-[13px] leading-5 text-muted">
          {posts.length === 0
            ? "No jobs posted yet. New posts from the VDSA team show up here."
            : query
              ? "No posts match your search."
              : hideSaved && posts.some((p) => !savedFromFeed.has(p.id)) === false
                ? "You've added every posted job to your board."
                : "No new jobs in this period. Try “Recent”."}
        </div>
      ) : (
        <div className={cx("mt-3 grid grid-cols-1 gap-2", grid && "sm:grid-cols-2 xl:grid-cols-3")}>
          {shown.map((post) => (
            <FeedCard
              key={post.id}
              post={post}
              saved={savedFromFeed.get(post.id)}
              isNew={isNewPost(post, seenBefore, new Date(now))}
              match={matches.get(post.id)}
              now={now}
              draggable={draggable}
              onSave={savePost}
              onOpenSaved={openJob}
              onOpen={openPost}
            />
          ))}
        </div>
      )}

      {limit && visible.length > limit && (
        <Link href="/feed" className="mt-2.5 self-start text-[12.5px] font-medium text-muted underline decoration-line-strong underline-offset-4 hover:text-fg">
          See all {visible.length} posts
        </Link>
      )}
    </section>
  );
}
