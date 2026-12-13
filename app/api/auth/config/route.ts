import { handle } from "@/lib/server/http";
import { previewSignInEnabled } from "@/lib/server/session";

/** What the sign-in page should offer. */
export async function GET() {
  return handle(async () => ({ preview: previewSignInEnabled(), firebase: false }));
}
