import { handle } from "@/lib/errors";
import { markAllRead } from "@/lib/services/notifications";
import { currentUser } from "@/lib/user";

export const POST = handle(async (req) => markAllRead(await currentUser(req)));
