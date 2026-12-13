"use client";

/** Jobs ranked by how well they fit the member, with what's missing for each. */
import { FileText, Sparkles, UserRound } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { inRange, type FeedRange } from "@/lib/feed";
import { isNewPost } from "@/lib/useFeed";
import { profileCompletion } from "@/lib/profile";
import { useApp } from "./AppShell";
import { FeedCard, FeedFilters, useNow } from "./Feed";
import { cx } from "./ui";

type Show = "new" | "all";

export function ForYouView() {
  const { posts, matches, savedFromFeed, profile, savePost, openJob, openPost, seenBefore } = useApp();
  const now = useNow();
  const [range, setRange] = useState<FeedRange>("recent");
  const [show, setShow] = useState<Show>("new");
  const [minScore, setMinScore] = useState(0);

  const ranked = useMemo(
    () =>
      posts
        .filter((p) => matches.has(p.id))
        .filter((p) => show === "all" || !savedFromFeed.has(p.id))
        .filter((p) => inRange(p, range, new Date(now)))
        .filter((p) => (matches.get(p.id)?.score ?? 0) >= minScore)
        .sort((a, b) => (matches.get(b.id)?.score ?? 0) - (matches.get(a.id)?.score ?? 0) || b.posted_at.localeCompare(a.posted_at)),
    [posts, matches, savedFromFeed, show, range, minScore, now],
  );

  if (!profile) return null;
  const { percent } = profileCompletion(profile);
  const noProfile = matches.size === 0;

  return (
    <section className="px-4 pb-8 pt-4 md:px-6 md:pt-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.02em]">
            <Sparkles className="size-5 text-accent" /> For you
          </h1>
          <p className="text-[13px] text-muted">Jobs ranked by your skills, experience, cities and the roles you want.</p>
        </div>
        {!noProfile && (
          <div className="flex items-center gap-1 rounded-lg border border-line bg-surface p-0.5 text-[12.5px]">
            {[
              { v: 0, l: "All" },
              { v: 60, l: "Good fit+" },
              { v: 80, l: "Strong fit" },
            ].map((o) => (
              <button key={o.v} type="button" aria-pressed={minScore === o.v} onClick={() => setMinScore(o.v)} className={cx("h-7 rounded-md px-2.5", minScore === o.v ? "bg-select font-medium text-select-fg" : "text-muted hover:text-fg")}>
                {o.l}
              </button>
            ))}
          </div>
        )}
      </header>

      {percent < 100 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3">
          <p className="min-w-0 flex-1 text-[13px] text-muted">
            <span className="font-medium text-fg">Profile {percent}% complete.</span> {profile.hasResume ? "Add more skills and preferences for sharper matches." : "Upload your resume for much better matches."}
          </p>
          <Link href={profile.hasResume ? "/profile" : "/resume"} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-fg shadow-primary hover:bg-primary-hover">
            {profile.hasResume ? <UserRound className="size-3.5" /> : <FileText className="size-3.5" />}
            {profile.hasResume ? "Complete profile" : "Upload resume"}
          </Link>
        </div>
      )}

      {noProfile ? (
        <div className="mx-auto mt-10 max-w-sm text-center">
          <Sparkles className="mx-auto size-7 text-subtle" />
          <h2 className="mt-3 text-[16px] font-semibold">Tell us what you&apos;re good at</h2>
          <p className="mt-1 text-[13px] text-muted">Add your skills or the roles you want, and we&apos;ll rank every posted job for you.</p>
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <FeedFilters range={range} onChange={setRange} />
            <label className="ml-auto flex items-center gap-2 text-[12.5px] text-muted">
              <input type="checkbox" checked={show === "all"} onChange={(e) => setShow(e.target.checked ? "all" : "new")} className="size-4 accent-[var(--color-accent)]" />
              Include jobs on my board
            </label>
          </div>
          {ranked.length === 0 ? (
            <p className="mt-10 text-center text-[13px] text-muted">No jobs match these filters. Try &quot;Recent&quot; or a lower fit.</p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-2.5 lg:grid-cols-2 2xl:grid-cols-3">
              {ranked.map((post) => (
                <FeedCard
                  key={post.id}
                  post={post}
                  saved={savedFromFeed.get(post.id)}
                  isNew={isNewPost(post, seenBefore, new Date(now))}
                  match={matches.get(post.id)}
                  now={now}
                  onSave={savePost}
                  onOpenSaved={openJob}
                  onOpen={openPost}
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Best-fitting jobs not yet on the board, for Home. Falls back to a prompt to add skills. */
export function TopMatches({ limit = 6, grid }: { limit?: number; grid?: boolean }) {
  const { posts, matches, savedFromFeed, profile, savePost, openJob, openPost, seenBefore } = useApp();
  const now = useNow();
  const top = useMemo(
    () =>
      posts
        .filter((p) => matches.has(p.id) && !savedFromFeed.has(p.id))
        .sort((a, b) => (matches.get(b.id)?.score ?? 0) - (matches.get(a.id)?.score ?? 0) || b.posted_at.localeCompare(a.posted_at))
        .slice(0, limit),
    [posts, matches, savedFromFeed, limit],
  );
  if (matches.size === 0) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line-strong/80 px-4 py-4">
        <p className="min-w-0 flex-1 text-[13px] text-muted">Upload your resume or add skills, and we&apos;ll rank every job by how well it fits you.</p>
        <Link href={profile?.hasResume ? "/profile#skills" : "/resume"} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-fg shadow-primary hover:bg-primary-hover">
          <FileText className="size-3.5" /> {profile?.hasResume ? "Add skills" : "Upload resume"}
        </Link>
      </div>
    );
  }
  if (top.length === 0) return <p className="rounded-xl border border-dashed border-line-strong/80 px-4 py-6 text-[13px] text-muted">You&apos;ve saved every matching job. New posts will show up here.</p>;
  return (
    <div className={cx("grid gap-2.5", grid ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1")}>
      {top.map((post) => (
        <FeedCard
          key={post.id}
          post={post}
          saved={undefined}
          isNew={isNewPost(post, seenBefore, new Date(now))}
          match={matches.get(post.id)}
          now={now}
          onSave={savePost}
          onOpenSaved={openJob}
          onOpen={openPost}
        />
      ))}
    </div>
  );
}
