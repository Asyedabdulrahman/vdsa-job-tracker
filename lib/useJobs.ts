"use client";

import { useCallback, useEffect, useState } from "react";
import { jobRepository, type JobRepository, type NewJob, type Placement } from "./store";
import type { Job, JobPatch, Status } from "./types";

/** React binding for the job repository. Components use this, never storage directly. */
export function useJobs(repo: JobRepository = jobRepository) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    const list = await repo.list();
    setJobs(list);
    setReady(true);
  }, [repo]);

  useEffect(() => {
    let live = true;
    repo.list().then((list) => {
      if (!live) return;
      setJobs(list);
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
    jobs,
    ready,
    createMany: (items: NewJob[]) => run(repo.createMany(items)),
    update: (id: string, patch: JobPatch) => run(repo.update(id, patch)),
    move: (id: string, status: Status, placement: Placement) => run(repo.move(id, status, placement)),
    remove: (id: string) => run(repo.remove(id)),
    restore: (job: Job) => run(repo.restore(job)),
  };
}
