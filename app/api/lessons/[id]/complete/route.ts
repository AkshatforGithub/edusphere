import { handle } from "@/lib/errors";
import { completeLesson } from "@/lib/services/progress";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/lessons/[id]/complete">) =>
  completeLesson(await currentUser(req), idParam((await ctx.params).id)),
);
