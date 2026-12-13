"use client";

import { useCallback, useEffect, useState } from "react";
import { jobRepository, type JobRepository, type NewJob, type Placement } from "./store";
import type { Job, JobPatch, Status } from "./types";

/**
 * React binding for the job repository. Components use this, never storage directly.
 * Changes show at once (optimistic) for moves; everything re-syncs from the server afterwards.
 */
export function useJobs(enabled = true, repo: JobRepository = jobRepository) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setJobs(await repo.list());
      setReady(true);
    } catch {
      /* the next change or visit retries */
    }
  }, [repo]);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    repo
      .list()
      .then((list) => {
        if (!live) return;
        setJobs(list);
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

  const move = useCallback(
    (id: string, status: Status, placement: Placement) => {
      // Show the card in its new column straight away; the server reply replaces this.
      setJobs((list) => {
        const job = list.find((j) => j.id === id);
        if (!job) return list;
        const others = list.filter((j) => j.id !== id);
        const moved = { ...job, status, position: placement === "top" ? -1 : 1e6 };
        return [...others, moved];
      });
      return run(repo.move(id, status, placement));
    },
    [repo, run],
  );

  return {
    jobs,
    ready,
    refresh,
    createMany: (items: NewJob[]) => run(repo.createMany(items)),
    update: (id: string, patch: JobPatch) => run(repo.update(id, patch)),
    move,
    remove: (id: string) => run(repo.remove(id)),
    restore: (job: Job) => run(repo.restore(job)),
  };
}
