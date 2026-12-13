"use client";

import { useCallback, useEffect, useState } from "react";
import { feedRepository, type FeedPost, type FeedRepository, type NewPost, type PostPatch } from "./feed";

/** React binding for the shared job feed. */
export function useFeed(enabled = true, repo: FeedRepository = feedRepository) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [ready, setReady] = useState(false);
  /** When the member last opened the feed; posts after it get a "New" badge. "" = first visit. */
  const [seenBefore, setSeenBefore] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setPosts(await repo.list());
      setReady(true);
    } catch {
      /* retried on the next change or visit */
    }
  }, [repo]);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    repo
      .open()
      .then(({ posts: list, seenBefore: seen }) => {
        if (!live) return;
        setPosts(list);
        setSeenBefore(seen);
        setReady(true);
      })
      .catch(() => live && setReady(true));
    const off = repo.subscribe(() => void refresh());
    return () => {
      live = false;
      off();
    };
  }, [repo, refresh, enabled]);

  const run = useCallback(
    async <T,>(op: Promise<T>): Promise<T> => {
      try {
        return await op;
      } finally {
        await refresh();
      }
    },
    [refresh],
  );

  return {
    posts,
    ready,
    seenBefore,
    refresh,
    publish: (items: NewPost[], postedBy: string) => run(repo.publish(items, postedBy)),
    update: (id: string, patch: PostPatch) => run(repo.update(id, patch)),
    remove: (id: string) => run(repo.remove(id)),
    restore: (id: string) => run(repo.restore(id)),
  };
}

/** New since the last visit; on a first visit, anything from the last 24 hours. */
export function isNewPost(post: FeedPost, seenBefore: string | null, now: Date = new Date()): boolean {
  if (seenBefore === null) return false;
  if (seenBefore) return post.posted_at > seenBefore;
  return now.getTime() - new Date(post.posted_at).getTime() < 24 * 3_600_000;
}
