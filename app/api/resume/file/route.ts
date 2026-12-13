import { handle, notFound } from "@/lib/server/http";
import { resumeFile } from "@/lib/server/resume";
import { requireMember } from "@/lib/server/session";

/** The member's own uploaded PDF. */
export async function GET() {
  return handle(async () => {
    const me = await requireMember();
    const file = await resumeFile(me.id);
    if (!file) throw notFound("No resume uploaded yet.");
    return new Response(new Uint8Array(file.data), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${file.name.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
