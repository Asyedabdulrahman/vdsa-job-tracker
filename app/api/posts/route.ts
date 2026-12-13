import { handle, readJson } from "@/lib/server/http";
import { listPosts, publishPosts } from "@/lib/server/posts";
import { touchFeedSeen } from "@/lib/server/profile";
import { requireAdmin, requireMember } from "@/lib/server/session";
import type { NewPost } from "@/lib/feed";

/** Live posts. `?visit=1` also records the visit and returns when the member last looked. */
export async function GET(req: Request) {
  return handle(async () => {
    const me = await requireMember();
    const visit = new URL(req.url).searchParams.get("visit") === "1";
    const [posts, seenBefore] = await Promise.all([listPosts(), visit ? touchFeedSeen(me.id) : Promise.resolve(null)]);
    return { posts, seenBefore };
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireAdmin();
    const body = await readJson<{ items?: NewPost[] }>(req);
    return { posts: await publishPosts(Array.isArray(body.items) ? body.items : [], me) };
  });
}
