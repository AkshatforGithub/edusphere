import { handle } from "@/lib/errors";
import { courseHistory } from "@/lib/services/courses";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const GET = handle(async (req, ctx: RouteContext<"/api/courses/[id]/history">) =>
  courseHistory(await currentUser(req), idParam((await ctx.params).id)),
);
