import { isUuid } from "@/lib/server/boards";
import { badRequest, handle, readJson } from "@/lib/server/http";
import { nudgeInactive } from "@/lib/server/impact";
import { requireAdmin } from "@/lib/server/session";

/** Nudge members who haven't applied this week. { memberIds } */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireAdmin();
    const b = await readJson(req);
    const ids = (Array.isArray(b.memberIds) ? b.memberIds : []).filter(isUuid);
    if (!ids.length) throw badRequest("Pick at least one member.");
    return { sent: await nudgeInactive(me.id, ids) };
  });
}
