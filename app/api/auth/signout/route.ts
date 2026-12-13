import { handle } from "@/lib/server/http";
import { clearSessionCookie } from "@/lib/server/session";

export async function POST() {
  return handle(async () => {
    await clearSessionCookie();
    return { ok: true };
  });
}
