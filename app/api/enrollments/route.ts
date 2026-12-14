import { handle } from "@/lib/errors";
import { myEnrollments } from "@/lib/services/enrollment";
import { currentUser } from "@/lib/user";

export const GET = handle(async (req) => myEnrollments(await currentUser(req)));
