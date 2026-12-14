import { z } from "zod";
import { audit, notify } from "../audit";
import { query, tx } from "../db";
import { AppError, badRequest, conflict, forbidden, notFound } from "../errors";
import { GradingInputError, aggregateRubric, type RubricItem } from "../grading";
import { GRADERS, requireRole, type User } from "../user";
import { parse } from "../validate";
import { canEdit } from "./courses";
import { issueIfEligible } from "./certificates";
import { pathFor, requireEnrollment } from "./progress";

type AssignmentRow = {
  id: number;
  title: string;
  instructions: string;
  rubric: RubricItem[];
  pass_percent: number;
  due_at: string | null;
  course_id: number;
  course_title: string;
  owner_id: string;
};

async function loadAssignment(id: number) {
  const [a] = await query<AssignmentRow>(
    `SELECT s.id, s.title, s.instructions, s.rubric, s.pass_percent, s.due_at, t.course_id, c.title AS course_title, c.owner_id
       FROM assignments s JOIN topics t ON t.id = s.topic_id JOIN courses c ON c.id = t.course_id WHERE s.id = $1`,
    [id],
  );
  if (!a) throw notFound("Assignment not found");
  return a;
}

const isPastDue = (a: { due_at: string | null }) => !!a.due_at && new Date(a.due_at).getTime() < Date.now();

export async function getAssignment(user: User, id: number) {
  const a = await loadAssignment(id);
  let status = "available";
  if (!canEdit(user, a) && !GRADERS.includes(user.role)) {
    await requireEnrollment(user, a.course_id);
    status = (await pathFor(user.id, a.course_id)).assignments.get(id) ?? "locked";
  }
  const [submission] = await query(
    `SELECT id, content, file_url, status, scores, total, max_total, passed, feedback, submitted_at, graded_at
       FROM submissions WHERE user_id = $1 AND assignment_id = $2`,
    [user.id, id],
  );
  return { ...a, status, past_due: isPastDue(a), submission: submission ?? null };
}

const submitInput = z.object({
  content: z.string().trim().min(20, "Write at least 20 characters").max(10000),
  file_url: z.url().max(500).nullable().optional(),
});

export async function submitAssignment(user: User, id: number, input: unknown) {
  requireRole(user, "learner");
  const data = parse(submitInput, input);
  const a = await loadAssignment(id);
  await requireEnrollment(user, a.course_id);
  const status = (await pathFor(user.id, a.course_id)).assignments.get(id);
  if (status === "locked") throw new AppError(403, "ASSIGNMENT_LOCKED", "Finish the topic's lessons first");
  if (isPastDue(a)) throw conflict("DEADLINE_PASSED", "The deadline for this assignment has passed");

  return tx(async (c) => {
    const ins = await c.query(
      `INSERT INTO submissions (user_id, assignment_id, content, file_url) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, assignment_id) DO NOTHING RETURNING id`,
      [user.id, id, data.content, data.file_url ?? null],
    );
    let subId: number;
    if (ins.rowCount) {
      subId = ins.rows[0].id;
    } else {
      const { rows } = await c.query("SELECT id, status, passed, content FROM submissions WHERE user_id = $1 AND assignment_id = $2 FOR UPDATE", [user.id, id]);
      const prev = rows[0];
      // the same content sent twice (double click, retry) is not an error
      if (prev.status === "submitted" && prev.content === data.content) return { id: prev.id, status: "submitted", duplicate: true };
      if (prev.status === "submitted") throw conflict("ALREADY_SUBMITTED", "Your submission is waiting for a grade");
      if (prev.passed) throw conflict("ALREADY_PASSED", "This assignment is already passed");
      // failed before: allow a resubmission, which goes back into the queue
      await c.query(
        `UPDATE submissions SET content = $2, file_url = $3, status = 'submitted', scores = NULL, total = NULL,
           max_total = NULL, passed = NULL, feedback = NULL, graded_by = NULL, graded_at = NULL, submitted_at = now() WHERE id = $1`,
        [prev.id, data.content, data.file_url ?? null],
      );
      subId = prev.id;
    }
    const graders = await c.query("SELECT id FROM users WHERE role = 'assessor'");
    for (const g of graders.rows) await notify(g.id, "review", `New submission from ${user.name}: ${a.title}`, c);
    await audit(user.id, "submission.create", "submission", subId, { assignment_id: id }, c);
    return { id: subId, status: "submitted", duplicate: false };
  });
}

export async function gradingQueue(user: User, opts: { status?: string } = {}) {
  requireRole(user, ...GRADERS);
  const status = opts.status === "graded" ? "graded" : "submitted";
  const params: unknown[] = [status];
  let scope = "";
  // instructors grade their own courses; assessors and admins see everything
  if (user.role === "instructor") {
    params.push(user.id);
    scope = "AND c.owner_id = $2";
  }
  return query(
    `SELECT s.id, s.status, s.content, s.file_url, s.submitted_at, s.total, s.max_total, s.passed, s.feedback, s.scores,
            u.name AS learner, a.id AS assignment_id, a.title AS assignment_title, a.rubric, a.pass_percent, a.due_at,
            c.title AS course_title
       FROM submissions s JOIN users u ON u.id = s.user_id JOIN assignments a ON a.id = s.assignment_id
       JOIN topics t ON t.id = a.topic_id JOIN courses c ON c.id = t.course_id
      WHERE s.status = $1 ${scope}
      ORDER BY s.submitted_at ${status === "submitted" ? "ASC" : "DESC"} LIMIT 100`,
    params,
  );
}

const gradeInput = z.object({
  scores: z.array(z.number().int()),
  feedback: z.string().trim().min(3, "Add a short feedback note").max(4000),
});

export async function gradeSubmission(user: User, submissionId: number, input: unknown) {
  requireRole(user, ...GRADERS);
  const data = parse(gradeInput, input);
  const [sub] = await query<{ id: number; user_id: string; assignment_id: number; status: string; total: number | null }>(
    "SELECT id, user_id, assignment_id, status, total FROM submissions WHERE id = $1",
    [submissionId],
  );
  if (!sub) throw notFound("Submission not found");
  const a = await loadAssignment(sub.assignment_id);
  if (user.role === "instructor" && a.owner_id !== user.id) throw forbidden("You can only grade your own courses");
  if (sub.user_id === user.id) throw forbidden("You cannot grade your own work");

  let result;
  try {
    result = aggregateRubric(a.rubric, data.scores, a.pass_percent);
  } catch (e) {
    if (e instanceof GradingInputError) throw badRequest(e.message);
    throw e;
  }

  return tx(async (c) => {
    await c.query(
      `UPDATE submissions SET status = 'graded', scores = $2, total = $3, max_total = $4, passed = $5, feedback = $6,
         graded_by = $7, graded_at = now() WHERE id = $1`,
      [submissionId, JSON.stringify(data.scores), result.total, result.max, result.passed, data.feedback, user.id],
    );
    const regrade = sub.status === "graded";
    await audit(user.id, regrade ? "submission.regrade" : "submission.grade", "submission", submissionId, { from: sub.total, to: result.total, passed: result.passed }, c);
    await notify(sub.user_id, "grade", `${a.title} ${regrade ? "re-graded" : "graded"}: ${result.total}/${result.max} (${result.passed ? "passed" : "not passed"})`, c);
    const certificate = result.passed ? await issueIfEligible(sub.user_id, a.course_id, c) : null;
    return { id: submissionId, ...result, regrade, certificate };
  });
}
