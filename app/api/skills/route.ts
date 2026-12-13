import { badRequest, handle, readJson, str, strList } from "@/lib/server/http";
import { answerSkill, confirmSuggested, getProfile, removeLearning } from "@/lib/server/profile";
import { requireMember } from "@/lib/server/session";

/**
 * Skill answers.
 *  { confirm: string[] }                      keep these suggested (from the resume) skills, drop the rest
 *  { skill, answer: "used" | "know" | "not_yet" }  a missing keyword while tailoring
 *  { skill, remove: "learning" }               take a skill off the learn-next list
 */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const body = await readJson(req);
    if (Array.isArray(body.confirm)) {
      await confirmSuggested(me.id, strList(body.confirm, 100, 60));
    } else if (body.remove === "learning") {
      await removeLearning(me.id, str(body.skill, 60));
    } else if (body.answer === "used" || body.answer === "know" || body.answer === "not_yet") {
      await answerSkill(me.id, str(body.skill, 60), body.answer);
    } else throw badRequest("Unknown skill action.");
    return { profile: await getProfile(me.id) };
  });
}
