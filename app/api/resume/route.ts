import { handle, HttpError } from "@/lib/server/http";
import { getProfile } from "@/lib/server/profile";
import { getResume, MAX_RESUME_BYTES, uploadResume } from "@/lib/server/resume";
import { requireMember } from "@/lib/server/session";
import { aiEnabled } from "@/lib/server/ai";

export async function GET() {
  return handle(async () => {
    const me = await requireMember();
    return { resume: await getResume(me.id), ai: aiEnabled() };
  });
}

/** Upload a PDF (multipart field "file"). */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > MAX_RESUME_BYTES + 100_000) throw new HttpError(400, "Please upload a PDF under 5 MB.");
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "Choose a PDF to upload.");
    const resume = await uploadResume(me.id, file);
    return { resume, profile: await getProfile(me.id) };
  });
}
