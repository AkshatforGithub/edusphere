import { handle } from "@/lib/errors";
import { overview } from "@/lib/services/analytics";
import { currentUser } from "@/lib/user";

export const GET = handle(async (req) => overview(await currentUser(req)));
