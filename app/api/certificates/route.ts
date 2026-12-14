import { handle } from "@/lib/errors";
import { myCertificates } from "@/lib/services/certificates";
import { currentUser } from "@/lib/user";

export const GET = handle(async (req) => myCertificates(await currentUser(req)));
