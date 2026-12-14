import { handle } from "@/lib/errors";
import { correctAnswerKey } from "@/lib/services/assessments";
import { currentUser } from "@/lib/user";
import { body, idParam } from "@/lib/validate";

export const PATCH = handle(async (req, ctx: RouteContext<"/api/questions/[id]">) =>
  correctAnswerKey(await currentUser(req), idParam((await ctx.params).id), await body(req)),
);
