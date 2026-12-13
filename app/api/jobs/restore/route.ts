import { changeBoard, isUuid } from "@/lib/server/boards";
import { badRequest, handle, readJson } from "@/lib/server/http";
import { requireMember } from "@/lib/server/session";
import { restoreJob } from "@/lib/jobOps";
import { sanitizeJob } from "@/lib/store";

/** Undo a delete: put the job back with its id and slot. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const body = await readJson<{ job?: unknown }>(req);
    const job = sanitizeJob(body.job);
    if (!job || !isUuid(job.id)) throw badRequest("Nothing to restore.");
    const restored = await changeBoard(me.id, (jobs) => {
      const r = restoreJob(jobs, job);
      return { jobs: r.jobs, result: r.job };
    });
    return { job: restored };
  });
}
