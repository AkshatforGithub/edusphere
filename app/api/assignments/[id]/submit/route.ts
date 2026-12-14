import { handle } from "@/lib/errors";
import { submitAssignment } from "@/lib/services/assignments";
import { currentUser } from "@/lib/user";
import { body, idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/assignments/[id]/submit">) =>
  submitAssignment(await currentUser(req), idParam((await ctx.params).id), await body(req)),
);
