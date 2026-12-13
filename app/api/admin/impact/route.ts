import { isIsoDate } from "@/lib/date";
import { handle } from "@/lib/server/http";
import { impactReport } from "@/lib/server/impact";
import { requireAdmin } from "@/lib/server/session";

/** ?today=YYYY-MM-DD in the admin's own timezone. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const t = new URL(req.url).searchParams.get("today") ?? "";
    const today = isIsoDate(t) ? t : new Date().toISOString().slice(0, 10);
    return { report: await impactReport(today) };
  });
}
