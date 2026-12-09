"use client";

import { useCallback, useEffect, useState } from "react";
import { feedRepository, type FeedPost, type FeedRepository, type NewPost, type PostPatch } from "./feed";

const SEEN_KEY = "vdsa-job-tracker:feed-seen:v1";

/** React binding for the shared job feed. */
export function useFeed(repo: FeedRepository = feedRepository) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [ready, setReady] = useState(false);
  /** When the member last opened the app; posts after it get a "New" badge. "" = first visit. */
  const [seenBefore, setSeenBefore] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setPosts(await repo.list());
    setReady(true);
  }, [repo]);

  useEffect(() => {
    let live = true;
    let seen = "";
    try {
      seen = window.localStorage.getItem(SEEN_KEY) ?? "";
      window.localStorage.setItem(SEEN_KEY, new Date().toISOString());
    } catch {
      /* private mode: treat as a first visit */
    }
    repo.list().then((list) => {
      if (!live) return;
      setPosts(list);
      setSeenBefore(seen);
      setReady(true);
    });
    const off = repo.subscribe(() => void refresh());
    return () => {
      live = false;
      off();
    };
  }, [repo, refresh]);

  const run = useCallback(
    async <T,>(op: Promise<T>): Promise<T> => {
      const result = await op;
      await refresh();
      return result;
    },
    [refresh],
  );

  return {
    posts,
    ready,
    seenBefore,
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
