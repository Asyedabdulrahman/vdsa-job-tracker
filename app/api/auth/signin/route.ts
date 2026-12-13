import { handle, HttpError, readJson, str } from "@/lib/server/http";
import { previewSignInEnabled, signInWithEmail } from "@/lib/server/session";

/** Preview sign-in (email + name). Firebase sign-in replaces this; see docs/SETUP.md. */
export async function POST(req: Request) {
  return handle(async () => {
    if (!previewSignInEnabled()) throw new HttpError(403, "Sign-in with email is turned off. Use Google sign-in.");
    const body = await readJson(req);
    const me = await signInWithEmail(str(body.email, 200), str(body.name, 120));
    return { me };
  });
}
