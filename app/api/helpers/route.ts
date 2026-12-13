import { handle } from "@/lib/server/http";
import { listHelpers } from "@/lib/server/referrals";
import { requireMember } from "@/lib/server/session";

/** Members who refer or help. ?company= ?topic= ?q= narrow the list. */
export async function GET(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const url = new URL(req.url);
    const pick = (k: string) => (url.searchParams.get(k) ?? "").trim().slice(0, 80) || undefined;
    return { helpers: await listHelpers(me.id, { company: pick("company"), topic: pick("topic"), q: pick("q") }) };
  });
}
