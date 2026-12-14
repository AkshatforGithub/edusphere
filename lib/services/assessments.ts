import { z } from "zod";
import { audit, notify } from "../audit";
import { query, tx } from "../db";
import { AppError, badRequest, conflict, forbidden, notFound } from "../errors";
import { GradingInputError, gradeMcq, type KeyedQuestion } from "../grading";
import { BUILDERS, requireRole, type User } from "../user";
import { parse } from "../validate";
import { issueIfEligible } from "./certificates";
import { canEdit } from "./courses";
import { pathFor, requireEnrollment } from "./progress";

type AssessmentRow = {
  id: number;
  title: string;
  max_attempts: number;
  pass_percent: number;
  version: number;
  due_at: string | null;
  course_id: number;
  course_title: string;
  owner_id: string;
};

async function loadAssessment(id: number) {
  const [a] = await query<AssessmentRow>(
    `SELECT a.id, a.title, a.max_attempts, a.pass_percent, a.version, a.due_at, t.course_id, c.title AS course_title, c.owner_id
       FROM assessments a JOIN topics t ON t.id = a.topic_id JOIN courses c ON c.id = t.course_id WHERE a.id = $1`,
    [id],
  );
  if (!a) throw notFound("Assessment not found");
  return a;
}

/** Questions as learners see them: no answer key. */
async function publicQuestions(assessmentId: number) {
  return query<{ id: number; prompt: string; options: string[]; points: number }>(
    "SELECT id, prompt, options, points FROM questions WHERE assessment_id = $1 ORDER BY position",
    [assessmentId],
  );
}

async function keyedQuestions(assessmentId: number) {
  return query<KeyedQuestion>(
    `SELECT id, correct_index, points, jsonb_array_length(options) AS option_count
       FROM questions WHERE assessment_id = $1 ORDER BY position`,
    [assessmentId],
  );
}

const isPastDue = (a: { due_at: string | null }) => !!a.due_at && new Date(a.due_at).getTime() < Date.now();

export async function getAssessment(user: User, id: number) {
  const a = await loadAssessment(id);
  const staff = canEdit(user, a);
  let status = "available";
  if (!staff) {
    await requireEnrollment(user, a.course_id);
    status = (await pathFor(user.id, a.course_id)).assessments.get(id) ?? "locked";
  }
  const attempts = await query<{ id: number; attempt_no: number; status: string; percent: number | null; passed: boolean | null; submitted_at: string | null }>(
    `SELECT id, attempt_no, status, percent, passed, submitted_at FROM attempts
      WHERE user_id = $1 AND assessment_id = $2 ORDER BY attempt_no`,
    [user.id, id],
  );
  return {
    id: a.id,
    title: a.title,
    course_id: a.course_id,
    course_title: a.course_title,
    max_attempts: a.max_attempts,
    pass_percent: a.pass_percent,
    due_at: a.due_at,
    past_due: isPastDue(a),
    status,
    attempts,
    attempts_left: Math.max(0, a.max_attempts - attempts.length),
    // questions are only shown once the quiz is unlocked
    questions: status === "locked" ? [] : await publicQuestions(id),
  };
}

export async function startAttempt(user: User, id: number) {
  requireRole(user, "learner");
  const a = await loadAssessment(id);
  await requireEnrollment(user, a.course_id);
  const status = (await pathFor(user.id, a.course_id)).assessments.get(id);
  if (status === "locked") throw new AppError(403, "ASSESSMENT_LOCKED", "Finish the topic's lessons first");
  if (status === "done") throw conflict("ALREADY_PASSED", "You already passed this assessment");
  if (isPastDue(a)) throw conflict("DEADLINE_PASSED", "The deadline for this assessment has passed");

  const attempt = await tx(async (c) => {
    // serialize attempt creation per learner and course
    await c.query("SELECT id FROM enrollments WHERE user_id = $1 AND course_id = $2 FOR UPDATE", [user.id, a.course_id]);
    const open = await c.query("SELECT id, attempt_no FROM attempts WHERE user_id = $1 AND assessment_id = $2 AND status = 'in_progress'", [user.id, id]);
    if (open.rows[0]) return { ...open.rows[0], resumed: true };
    const used = await c.query("SELECT COUNT(*)::int AS n FROM attempts WHERE user_id = $1 AND assessment_id = $2", [user.id, id]);
    if (used.rows[0].n >= a.max_attempts) throw conflict("ATTEMPT_LIMIT", `All ${a.max_attempts} attempts are used`);
    const ins = await c.query(
      `INSERT INTO attempts (user_id, assessment_id, attempt_no, assessment_version) VALUES ($1, $2, $3, $4) RETURNING id, attempt_no`,
      [user.id, id, used.rows[0].n + 1, a.version],
    );
    return { ...ins.rows[0], resumed: false };
  });
  return { attempt_id: attempt.id, attempt_no: attempt.attempt_no, resumed: attempt.resumed, max_attempts: a.max_attempts, questions: await publicQuestions(id) };
}

const submitInput = z.object({ answers: z.array(z.number().int().nullable()) });

export async function submitAttempt(user: User, attemptId: number, input: unknown) {
  const { answers } = parse(submitInput, input);
  const [row] = await query<{ id: number; user_id: string; assessment_id: number; status: string }>(
    "SELECT id, user_id, assessment_id, status FROM attempts WHERE id = $1",
    [attemptId],
  );
  // other learners' attempts look like they don't exist
  if (!row || row.user_id !== user.id) throw notFound("Attempt not found");
  const a = await loadAssessment(row.assessment_id);
  if (isPastDue(a)) throw conflict("DEADLINE_PASSED", "The deadline for this assessment has passed");
  const questions = await keyedQuestions(a.id);
  let graded;
  try {
    graded = gradeMcq(questions, answers);
  } catch (e) {
    if (e instanceof GradingInputError) throw badRequest(e.message);
    throw e;
  }
  const passed = graded.percent >= a.pass_percent;

  await tx(async (c) => {
    const upd = await c.query(
      `UPDATE attempts SET status = 'graded', answers = $2, score = $3, max_score = $4, percent = $5, passed = $6, submitted_at = now()
        WHERE id = $1 AND status = 'in_progress'`,
      [attemptId, JSON.stringify(answers), graded.score, graded.max, graded.percent, passed],
    );
    // a second submit of the same attempt changes nothing
    if (!upd.rowCount) throw conflict("ALREADY_SUBMITTED", "This attempt was already submitted");
    await notify(user.id, "grade", `${a.title} graded: ${graded.percent}% (${passed ? "passed" : "not passed"})`, c);
    await audit(user.id, "attempt.submit", "attempt", attemptId, { percent: graded.percent, passed }, c);
  });

  const certificate = passed ? await issueIfEligible(user.id, a.course_id) : null;
  return { certificate, attempt_id: attemptId, score: graded.score, max_score: graded.max, percent: graded.percent, passed, pass_percent: a.pass_percent, results: graded.results };
}

/** Fix an answer key, bump the assessment version and re-score every graded attempt. */
export async function correctAnswerKey(user: User, questionId: number, input: unknown) {
  requireRole(user, ...BUILDERS);
  const { correct_index } = parse(z.object({ correct_index: z.number().int().min(0) }), input);
  const [q] = await query<{ assessment_id: number; correct_index: number; option_count: number }>(
    "SELECT assessment_id, correct_index, jsonb_array_length(options) AS option_count FROM questions WHERE id = $1",
    [questionId],
  );
  if (!q) throw notFound("Question not found");
  const a = await loadAssessment(q.assessment_id);
  if (!canEdit(user, a)) throw forbidden("You can only edit your own courses");
  if (correct_index >= q.option_count) throw badRequest("correct_index must point at an option");

  return tx(async (c) => {
    await c.query("SELECT id FROM assessments WHERE id = $1 FOR UPDATE", [a.id]);
    await c.query("UPDATE questions SET correct_index = $2 WHERE id = $1", [questionId, correct_index]);
    await c.query("UPDATE assessments SET version = version + 1 WHERE id = $1", [a.id]);
    const keyed = (
      await c.query(
        "SELECT id, correct_index, points, jsonb_array_length(options) AS option_count FROM questions WHERE assessment_id = $1 ORDER BY position",
        [a.id],
      )
    ).rows as KeyedQuestion[];
    const graded = await c.query("SELECT id, user_id, answers, percent, passed FROM attempts WHERE assessment_id = $1 AND status = 'graded'", [a.id]);
    const changed: { attempt_id: number; user_id: string; from: number; to: number }[] = [];
    for (const att of graded.rows) {
      const r = gradeMcq(keyed, att.answers);
      const passed = r.percent >= a.pass_percent;
      if (r.percent !== att.percent || passed !== att.passed) {
        await c.query("UPDATE attempts SET score = $2, max_score = $3, percent = $4, passed = $5 WHERE id = $1", [att.id, r.score, r.max, r.percent, passed]);
        changed.push({ attempt_id: att.id, user_id: att.user_id, from: att.percent, to: r.percent });
        await notify(att.user_id, "regrade", `${a.title} was re-evaluated: ${att.percent}% → ${r.percent}%`, c);
      }
    }
    await audit(user.id, "assessment.regrade", "assessment", a.id, { question_id: questionId, from: q.correct_index, to: correct_index, changed }, c);
    return { assessment_id: a.id, version: a.version + 1, regraded: graded.rowCount, changed };
  });
}
