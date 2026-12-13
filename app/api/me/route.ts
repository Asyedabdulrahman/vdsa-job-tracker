import { handle, readJson } from "@/lib/server/http";
import { getProfile, getSettings, updateProfile } from "@/lib/server/profile";
import { currentMember, requireMember } from "@/lib/server/session";
import type { ProfilePatch } from "@/lib/profile";

/** The signed-in member with profile and goal settings, or { me: null }. */
export async function GET(req: Request) {
  return handle(async () => {
    const me = await currentMember();
    if (!me) return { me: null };
    const today = new URL(req.url).searchParams.get("today") ?? "";
    const [profile, settings] = await Promise.all([getProfile(me.id), getSettings(me.id, today)]);
    return { me, profile, settings };
  });
}

export async function PATCH(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const body = await readJson<ProfilePatch & { finishOnboarding?: boolean }>(req);
    return { profile: await updateProfile(me, body) };
  });
}
