import { handle } from "@/lib/errors";
import { gradeSubmission } from "@/lib/services/assignments";
import { currentUser } from "@/lib/user";
import { body, idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/submissions/[id]/grade">) =>
  gradeSubmission(await currentUser(req), idParam((await ctx.params).id), await body(req)),
);
