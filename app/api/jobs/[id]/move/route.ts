import { changeBoard, isUuid, serverClock } from "@/lib/server/boards";
import { badRequest, handle, notFound, readJson } from "@/lib/server/http";
import { requireMember } from "@/lib/server/session";
import { moveJob, type Placement } from "@/lib/jobOps";
import { STATUSES, type Status } from "@/lib/types";

export async function POST(req: Request, ctx: RouteContext<"/api/jobs/[id]/move">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound("Job not found.");
    const body = await readJson<{ status?: Status; placement?: Placement; today?: string }>(req);
    if (!body.status || !STATUSES.includes(body.status)) throw badRequest("Unknown column.");
    const p = body.placement;
    const placement: Placement = p === "top" || p === "end" ? p : p && typeof p === "object" && typeof p.before === "string" ? { before: p.before } : "end";
    try {
      const job = await changeBoard(me.id, (jobs) => {
        const r = moveJob(jobs, id, body.status!, placement, serverClock(body.today));
        return { jobs: r.jobs, result: r.job };
      });
      return { job };
    } catch (e) {
      if (e instanceof Error && /not found/.test(e.message)) throw notFound("Job not found.");
      throw e;
    }
  });
}
