"use client";

import { useApp } from "./AppShell";
import { FeedPanel } from "./Feed";

export function FeedView() {
  const { posts, savedFromFeed } = useApp();
  return (
    <section className="px-4 pb-8 pt-4 md:px-6 md:pt-5">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em]">Job feed</h1>
        <p className="text-[13px] text-muted">
          {posts.length} {posts.length === 1 ? "job" : "jobs"} posted by the VDSA team · {savedFromFeed.size} on your board
        </p>
      </header>
      <FeedPanel search grid className="mt-4" />
    </section>
  );
}
