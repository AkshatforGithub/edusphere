import { handle } from "@/lib/errors";
import { listNotifications } from "@/lib/services/notifications";
import { currentUser } from "@/lib/user";

export const GET = handle(async (req) => listNotifications(await currentUser(req)));
