import { badRequest, handle, readJson, str } from "@/lib/server/http";
import { addAllowed, listAllowed, removeAllowed } from "@/lib/server/impact";
import { requireAdmin } from "@/lib/server/session";

/** The VDSA member list: who may sign in when REQUIRE_MEMBER_LIST=true. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return await listAllowed();
  });
}

/** { text }: pasted lines of "email, name, phone, batch". */
export async function POST(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const b = await readJson(req);
    const text = typeof b.text === "string" ? b.text.slice(0, 2_000_000) : "";
    const added = await addAllowed(text);
    if (!added) throw badRequest("No email addresses found. Paste one member per line.");
    return { added, ...(await listAllowed()) };
  });
}

/** { email } */
export async function DELETE(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const b = await readJson(req);
    const email = str(b.email, 200);
    if (!email) throw badRequest("Which email?");
    await removeAllowed(email);
    return await listAllowed();
  });
}
