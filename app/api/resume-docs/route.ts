import { isUuid } from "@/lib/server/boards";
import { handle, readJson, str } from "@/lib/server/http";
import { createDoc, listDocs } from "@/lib/server/resume";
import { requireMember } from "@/lib/server/session";

export async function GET() {
  return handle(async () => {
    const me = await requireMember();
    return { docs: await listDocs(me.id) };
  });
}

/** New version: a copy of `from` (or the main resume), tailored for `postId` when given. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const body = await readJson(req);
    const from = isUuid(body.from) ? body.from : undefined;
    const postId = isUuid(body.postId) ? body.postId : undefined;
    return { doc: await createDoc(me.id, { from, postId, title: str(body.title, 80) }) };
  });
}
