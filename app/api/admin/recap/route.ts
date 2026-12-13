import { isIsoDate } from "@/lib/date";
import { handle, readJson } from "@/lib/server/http";
import { sendWeeklyRecap } from "@/lib/server/impact";
import { requireAdmin } from "@/lib/server/session";

/** Send every member their week in numbers. { today } */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireAdmin();
    const b = await readJson(req);
    const today = typeof b.today === "string" && isIsoDate(b.today) ? b.today : new Date().toISOString().slice(0, 10);
    return { sent: await sendWeeklyRecap(me.id, today) };
  });
}
