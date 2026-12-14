import { handle } from "@/lib/errors";
import { addAssessment } from "@/lib/services/courses";
import { currentUser } from "@/lib/user";
import { body, idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/topics/[id]/assessments">) =>
  addAssessment(await currentUser(req), idParam((await ctx.params).id), await body(req)),
);
