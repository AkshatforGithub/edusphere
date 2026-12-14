import { handle } from "@/lib/errors";
import { courseProgress } from "@/lib/services/progress";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const GET = handle(async (req, ctx: RouteContext<"/api/courses/[id]/progress">) =>
  courseProgress(await currentUser(req), idParam((await ctx.params).id)),
);
