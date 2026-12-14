import { handle } from "@/lib/errors";
import { gradingQueue } from "@/lib/services/assignments";
import { currentUser } from "@/lib/user";

export const GET = handle(async (req) =>
  gradingQueue(await currentUser(req), { status: new URL(req.url).searchParams.get("status") ?? undefined }),
);
