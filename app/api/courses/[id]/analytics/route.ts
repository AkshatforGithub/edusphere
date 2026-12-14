import { handle } from "@/lib/errors";
import { courseAnalytics } from "@/lib/services/analytics";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const GET = handle(async (req, ctx: RouteContext<"/api/courses/[id]/analytics">) =>
  courseAnalytics(await currentUser(req), idParam((await ctx.params).id)),
);
