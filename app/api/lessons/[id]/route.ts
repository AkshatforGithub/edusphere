import { handle } from "@/lib/errors";
import { getLesson } from "@/lib/services/progress";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const GET = handle(async (req, ctx: RouteContext<"/api/lessons/[id]">) =>
  getLesson(await currentUser(req), idParam((await ctx.params).id)),
);
