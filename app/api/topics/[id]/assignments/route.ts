import { handle } from "@/lib/errors";
import { addAssignment } from "@/lib/services/courses";
import { currentUser } from "@/lib/user";
import { body, idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/topics/[id]/assignments">) =>
  addAssignment(await currentUser(req), idParam((await ctx.params).id), await body(req)),
);
