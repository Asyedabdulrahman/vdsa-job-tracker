import { changeBoard, isUuid, serverClock } from "@/lib/server/boards";
import { handle, notFound, readJson } from "@/lib/server/http";
import { requireMember } from "@/lib/server/session";
import { removeJob, updateJob } from "@/lib/jobOps";
import type { JobPatch } from "@/lib/types";

const missing = (e: unknown) => e instanceof Error && /not found/.test(e.message);

export async function PATCH(req: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound("Job not found.");
    const body = await readJson<{ patch?: JobPatch; today?: string }>(req);
    try {
      const job = await changeBoard(me.id, (jobs) => {
        const r = updateJob(jobs, id, body.patch ?? {}, serverClock(body.today));
        return { jobs: r.jobs, result: r.job };
      });
      return { job };
    } catch (e) {
      if (missing(e)) throw notFound("Job not found.");
      throw e;
    }
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound("Job not found.");
    try {
      const job = await changeBoard(me.id, (jobs) => {
        const r = removeJob(jobs, id);
        return { jobs: r.jobs, result: r.job };
      });
      return { job };
    } catch (e) {
      if (missing(e)) throw notFound("Job not found.");
      throw e;
    }
  });
}
