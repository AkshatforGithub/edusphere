import { z } from "zod";
import { ask } from "@/lib/assistant";
import { AppError, handle } from "@/lib/errors";
import { currentUser } from "@/lib/user";
import { body, parse } from "@/lib/validate";

const input = z.object({
  question: z.string().trim().min(1, "Ask a question").max(300, "Keep questions under 300 characters"),
  course_id: z.number().int().positive().optional(),
});

export const POST = handle(async (req) => {
  if (process.env.AI_ENABLED === "false") throw new AppError(503, "ASSISTANT_OFF", "The study assistant is turned off");
  const user = await currentUser(req);
  const { question, course_id } = parse(input, await body(req));
  return ask(user, question, course_id);
});
