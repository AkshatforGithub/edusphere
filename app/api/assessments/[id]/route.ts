import { handle } from "@/lib/errors";
import { getAssessment } from "@/lib/services/assessments";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const GET = handle(async (req, ctx: RouteContext<"/api/assessments/[id]">) =>
  getAssessment(await currentUser(req), idParam((await ctx.params).id)),
);
