import { z } from "zod";
import { query } from "../db";
import type { User } from "../user";
import { parse } from "../validate";

const input = z.object({
  question: z.string().trim().min(1).max(300),
  answer: z.string().trim().min(1).max(4000),
  helpful: z.boolean(),
  correction: z.string().trim().max(1000).nullable().optional(),
  course_id: z.number().int().positive().nullable().optional(),
});

export async function saveFeedback(user: User, body: unknown) {
  const d = parse(input, body);
  const [row] = await query<{ id: number }>(
    `INSERT INTO ai_feedback (user_id, course_id, question, answer, helpful, correction) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [user.id, d.course_id ?? null, d.question, d.answer, d.helpful, d.correction ?? null],
  );
  return { id: row.id };
}
