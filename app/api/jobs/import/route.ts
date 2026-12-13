import { randomUUID } from "node:crypto";
import { changeBoard, isUuid } from "@/lib/server/boards";
import { badRequest, handle, readJson } from "@/lib/server/http";
import { requireMember } from "@/lib/server/session";
import { normalize } from "@/lib/jobOps";
import { sanitizeJob } from "@/lib/store";

/**
 * First sign-in: bring over jobs saved in this browser before accounts existed.
 * Jobs already on the board (same id, or same company + role + link) are skipped.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const body = await readJson<{ jobs?: unknown[] }>(req);
    const incoming = (Array.isArray(body.jobs) ? body.jobs : []).slice(0, 1000).map(sanitizeJob).filter((j) => !!j);
    if (!incoming.length) throw badRequest("No jobs to import.");
    const key = (j: { company: string; role: string; apply_link: string }) => `${j.company}|${j.role}|${j.apply_link}`.toLowerCase();
    const added = await changeBoard(me.id, (jobs) => {
      const ids = new Set(jobs.map((j) => j.id));
      const keys = new Set(jobs.map(key));
      const fresh = incoming
        .filter((j) => !ids.has(j.id) && !keys.has(key(j)))
        .map((j) => ({ ...j, id: isUuid(j.id) ? j.id : randomUUID(), source_post_id: isUuid(j.source_post_id) ? j.source_post_id : "", resume_doc_id: "" }));
      return { jobs: normalize([...jobs, ...fresh]), result: fresh.length };
    });
    return { imported: added };
  });
}
