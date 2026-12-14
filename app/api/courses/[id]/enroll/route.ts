import { handle } from "@/lib/errors";
import { enroll } from "@/lib/services/enrollment";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/courses/[id]/enroll">) => {
  const input = await req.json().catch(() => ({}));
  return enroll(await currentUser(req), idParam((await ctx.params).id), input);
});
