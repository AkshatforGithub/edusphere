import { handle } from "@/lib/errors";
import { submitAttempt } from "@/lib/services/assessments";
import { currentUser } from "@/lib/user";
import { body, idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/attempts/[id]/submit">) =>
  submitAttempt(await currentUser(req), idParam((await ctx.params).id), await body(req)),
);
