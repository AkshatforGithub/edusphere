import { handle } from "@/lib/errors";
import { claimCertificate } from "@/lib/services/certificates";
import { currentUser } from "@/lib/user";
import { idParam } from "@/lib/validate";

export const POST = handle(async (req, ctx: RouteContext<"/api/courses/[id]/certificate">) =>
  claimCertificate(await currentUser(req), idParam((await ctx.params).id)),
);
