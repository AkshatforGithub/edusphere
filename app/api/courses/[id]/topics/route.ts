import { handle } from "@/lib/errors";
import { addTopic } from "@/lib/services/courses";
import { currentUser } from "@/lib/user";
import { body, idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/courses/[id]/topics">) =>
  addTopic(await currentUser(req), idParam((await ctx.params).id), await body(req)),
);
