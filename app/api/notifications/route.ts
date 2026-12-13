import { handle } from "@/lib/server/http";
import { listNotifications, markAllRead } from "@/lib/server/notify";
import { requireMember } from "@/lib/server/session";

export async function GET() {
  return handle(async () => {
    const me = await requireMember();
    return await listNotifications(me.id);
  });
}

/** Mark everything read. */
export async function POST() {
  return handle(async () => {
    const me = await requireMember();
    await markAllRead(me.id);
    return { ok: true };
  });
}
