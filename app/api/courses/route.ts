import { handle } from "@/lib/errors";
import { createCourse, listCourses } from "@/lib/services/courses";
import { currentUser } from "@/lib/user";
import { body } from "@/lib/validate";

export const GET = handle(async (req) => {
  const url = new URL(req.url);
  return listCourses(await currentUser(req), {
    q: url.searchParams.get("q") ?? undefined,
    category: url.searchParams.get("category") ?? undefined,
    mine: url.searchParams.get("mine") === "1",
  });
});

export const POST = handle(async (req) => createCourse(await currentUser(req), await body(req)));
