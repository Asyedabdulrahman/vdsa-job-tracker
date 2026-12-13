import { isUuid } from "@/lib/server/boards";
import { badRequest, handle, readJson, str } from "@/lib/server/http";
import { createRequest, listRequests } from "@/lib/server/referrals";
import { requireMember } from "@/lib/server/session";

export async function GET() {
  return handle(async () => {
    const me = await requireMember();
    return await listRequests(me.id);
  });
}

/** Ask a member for a referral or guidance. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const b = await readJson(req);
    if (!isUuid(b.referrerId)) throw badRequest("Pick a member to ask.");
    const kind = b.kind === "guidance" ? "guidance" : "referral";
    const note = str(b.note, 1200);
    if (note.length < 20) throw badRequest("Add a short note (a line or two) so they know who you are.");
    const r = await createRequest(me.id, {
      referrerId: b.referrerId,
      kind,
      company: str(b.company, 120),
      role: str(b.role, 160),
      applyLink: str(b.applyLink, 500),
      topic: str(b.topic, 60),
      note,
      postId: isUuid(b.postId) ? b.postId : undefined,
      jobId: isUuid(b.jobId) ? b.jobId : undefined,
    });
    return { id: r.id, ...(await listRequests(me.id)) };
  });
}
