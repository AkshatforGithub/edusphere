import { handle } from "@/lib/errors";
import { getAssignment } from "@/lib/services/assignments";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const GET = handle(async (req, ctx: RouteContext<"/api/assignments/[id]">) =>
  getAssignment(await currentUser(req), idParam((await ctx.params).id)),
);
