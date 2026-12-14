import { handle } from "@/lib/errors";
import { getOutline, updateCourse } from "@/lib/services/courses";
import { currentUser } from "@/lib/user";
import { body, idParam } from "@/lib/validate";

export const GET = handle(async (req, ctx: RouteContext<"/api/courses/[id]">) =>
  getOutline(await currentUser(req), idParam((await ctx.params).id)),
);

export const PATCH = handle(async (req, ctx: RouteContext<"/api/courses/[id]">) =>
  updateCourse(await currentUser(req), idParam((await ctx.params).id), await body(req)),
);
