import { changeBoard, listJobs, serverClock } from "@/lib/server/boards";
import { badRequest, handle, readJson } from "@/lib/server/http";
import { requireMember } from "@/lib/server/session";
import { createJobs, type NewJob } from "@/lib/jobOps";

export async function GET() {
  return handle(async () => {
    const me = await requireMember();
    return { jobs: await listJobs(me.id) };
  });
}

/** Add jobs to the top of their columns. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const body = await readJson<{ items?: NewJob[]; today?: string }>(req);
    const items = Array.isArray(body.items) ? body.items.filter((i) => i && typeof i.company === "string" && i.company.trim()) : [];
    if (!items.length || items.length > 200) throw badRequest("Send between 1 and 200 jobs.");
    const created = await changeBoard(me.id, (jobs) => {
      const r = createJobs(jobs, items, serverClock(body.today));
      return { jobs: r.jobs, result: r.created };
    });
    return { jobs: created };
  });
}
