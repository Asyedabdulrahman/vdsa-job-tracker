import { isUuid } from "@/lib/server/boards";
import { badRequest, handle, notFound, readJson, str } from "@/lib/server/http";
import { listRequests, respond } from "@/lib/server/referrals";
import { requireMember } from "@/lib/server/session";

const ACTIONS = ["accept", "decline", "referred", "cancel"] as const;

/** { action: "accept" | "decline" | "referred" | "cancel", note? } */
export async function PATCH(req: Request, ctx: RouteContext<"/api/referrals/[id]">) {
  return handle(async () => {
    const me = await requireMember();
    const { id } = await ctx.params;
    if (!isUuid(id)) throw notFound();
    const b = await readJson(req);
    const action = ACTIONS.find((a) => a === b.action);
    if (!action) throw badRequest("Unknown action.");
    await respond(me.id, id, action, str(b.note, 600));
    return await listRequests(me.id);
  });
}
