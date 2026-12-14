import { handle } from "@/lib/errors";
import { startAttempt } from "@/lib/services/assessments";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/assessments/[id]/attempts">) =>
  startAttempt(await currentUser(req), idParam((await ctx.params).id)),
);
