import { handle } from "@/lib/errors";
import { revokeCertificate, verifyCertificate } from "@/lib/services/certificates";
import { currentUser } from "@/lib/user";

// public: anyone can verify a certificate code
export const GET = handle(async (_req, ctx: RouteContext<"/api/certificates/[code]">) => verifyCertificate((await ctx.params).code));

export const DELETE = handle(async (req, ctx: RouteContext<"/api/certificates/[code]">) => {
  const reason = new URL(req.url).searchParams.get("reason") ?? "Revoked by admin";
  return revokeCertificate(await currentUser(req), (await ctx.params).code, reason);
});
