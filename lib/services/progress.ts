import type { PoolClient } from "pg";
import { pool, query } from "../db";
import { AppError, forbidden, notFound } from "../errors";
import { computePath, type LearnerState, type TopicShape } from "../progress-rules";
import { issueIfEligible } from "./certificates";
import { canEdit, getOutline } from "./courses";
import type { User } from "../user";

type Db = Pick<PoolClient, "query">;

export async function courseShape(courseId: number, db: Db = pool): Promise<TopicShape[]> {
  const { rows } = await db.query(
    `SELECT t.id,
       COALESCE((SELECT array_agg(l.id ORDER BY l.position) FROM lessons l WHERE l.topic_id = t.id), '{}') AS lessons,
       COALESCE((SELECT array_agg(a.id ORDER BY a.id) FROM assessments a WHERE a.topic_id = t.id), '{}') AS assessments,
       COALESCE((SELECT array_agg(s.id ORDER BY s.id) FROM assignments s WHERE s.topic_id = t.id), '{}') AS assignments
     FROM topics t WHERE t.course_id = $1 ORDER BY t.position`,
    [courseId],
  );
  return rows as TopicShape[];
}

export async function learnerState(userId: string, courseId: number, db: Db = pool): Promise<LearnerState> {
  const [lessons, passed, subs] = await Promise.all([
    db.query(
      `SELECT lp.lesson_id FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id
        JOIN topics t ON t.id = l.topic_id WHERE lp.user_id = $1 AND t.course_id = $2`,
      [userId, courseId],
    ),
    db.query(
      `SELECT DISTINCT a.id FROM attempts at JOIN assessments a ON a.id = at.assessment_id
        JOIN topics t ON t.id = a.topic_id WHERE at.user_id = $1 AND t.course_id = $2 AND at.passed`,
      [userId, courseId],
    ),
    db.query(
      `SELECT s.assignment_id, s.status, s.passed FROM submissions s JOIN assignments a ON a.id = s.assignment_id
        JOIN topics t ON t.id = a.topic_id WHERE s.user_id = $1 AND t.course_id = $2`,
      [userId, courseId],
    ),
  ]);
  return {
    completedLessons: new Set(lessons.rows.map((r) => r.lesson_id)),
    passedAssessments: new Set(passed.rows.map((r) => r.id)),
    assignments: new Map(
      subs.rows.map((r) => [r.assignment_id, r.status === "submitted" ? "submitted" : r.passed ? "passed" : "failed"]),
    ),
  };
}

export async function isEnrolled(userId: string, courseId: number, db: Db = pool) {
  const { rows } = await db.query("SELECT 1 FROM enrollments WHERE user_id = $1 AND course_id = $2", [userId, courseId]);
  return rows.length > 0;
}

export async function requireEnrollment(user: User, courseId: number, db: Db = pool) {
  if (!(await isEnrolled(user.id, courseId, db))) throw new AppError(403, "NOT_ENROLLED", "Enroll in this course first");
}

export async function pathFor(userId: string, courseId: number, db: Db = pool) {
  const [shape, state] = await Promise.all([courseShape(courseId, db), learnerState(userId, courseId, db)]);
  return computePath(shape, state);
}

/** Outline with the learner's status on every item. */
export async function courseProgress(user: User, courseId: number) {
  // the outline check runs first (it enforces visibility); the rest is independent, so run it together
  const outline = await getOutline(user, courseId);
  const [enrolled, learnerPath, certs, attempts] = await Promise.all([
    isEnrolled(user.id, courseId),
    pathFor(user.id, courseId),
    query<{ code: string; issued_at: string }>("SELECT code, issued_at FROM certificates WHERE user_id = $1 AND course_id = $2", [user.id, courseId]),
    query<{ assessment_id: number; used: number; best: number | null }>(
      `SELECT at.assessment_id, COUNT(*)::int AS used, MAX(at.percent) AS best FROM attempts at
        JOIN assessments a ON a.id = at.assessment_id JOIN topics t ON t.id = a.topic_id
        WHERE at.user_id = $1 AND t.course_id = $2 GROUP BY at.assessment_id`,
      [user.id, courseId],
    ),
  ]);
  // not enrolled: everything shows as locked
  const path =
    !enrolled && user.role === "learner"
      ? computePath([], { completedLessons: new Set(), passedAssessments: new Set(), assignments: new Map() })
      : learnerPath;
  const cert = certs[0];
  const byAssessment = new Map(attempts.map((a) => [a.assessment_id, a]));
  return {
    ...outline,
    enrolled,
    percent: path.percent,
    certificate_eligible: path.certificateEligible,
    certificate: cert ?? null,
    topics: outline.topics.map((t) => ({
      ...t,
      lessons: t.lessons.map((l) => ({ ...l, status: path.lessons.get(l.id) ?? "locked" })),
      assessments: t.assessments.map((a) => ({
        ...a,
        status: path.assessments.get(a.id) ?? "locked",
        attempts_used: byAssessment.get(a.id)?.used ?? 0,
        best_percent: byAssessment.get(a.id)?.best ?? null,
      })),
      assignments: t.assignments.map((s) => ({ ...s, status: path.assignments.get(s.id) ?? "locked" })),
    })),
  };
}

async function lessonCourse(lessonId: number) {
  const [row] = await query<{ course_id: number; owner_id: string }>(
    `SELECT t.course_id, c.owner_id FROM lessons l JOIN topics t ON t.id = l.topic_id
       JOIN courses c ON c.id = t.course_id WHERE l.id = $1`,
    [lessonId],
  );
  if (!row) throw notFound("Lesson not found");
  return row;
}

/** Lesson content is only served when the lesson is unlocked for this learner. */
export async function getLesson(user: User, lessonId: number) {
  const { course_id, owner_id } = await lessonCourse(lessonId);
  let status = "done";
  if (!canEdit(user, { owner_id })) {
    await requireEnrollment(user, course_id);
    status = (await pathFor(user.id, course_id)).lessons.get(lessonId) ?? "locked";
    if (status === "locked") throw new AppError(403, "LESSON_LOCKED", "Finish the earlier lessons first");
  }
  const [lesson] = await query<{ id: number; title: string; body: string; video_url: string | null; minutes: number; topic_title: string }>(
    `SELECT l.id, l.title, l.body, l.video_url, l.minutes, t.title AS topic_title
       FROM lessons l JOIN topics t ON t.id = l.topic_id WHERE l.id = $1`,
    [lessonId],
  );
  return { ...lesson, course_id, status, video: videoPlayback(lesson.video_url, lesson.minutes) };
}

/** Mock streaming provider: turns a stored mock:// reference into a playback descriptor. */
export function videoPlayback(ref: string | null, minutes: number) {
  if (!ref) return null;
  if (!ref.startsWith("mock://stream/")) return { provider: "external", url: ref, duration_s: minutes * 60 };
  const id = ref.slice("mock://stream/".length);
  return { provider: "mock-stream", id, url: `https://stream.mock/edusphere/${id}.m3u8`, duration_s: minutes * 60 };
}

export async function completeLesson(user: User, lessonId: number) {
  const { course_id } = await lessonCourse(lessonId);
  if (user.role !== "learner") throw forbidden("Only learners track progress");
  await requireEnrollment(user, course_id);
  const status = (await pathFor(user.id, course_id)).lessons.get(lessonId);
  if (status === "locked") throw new AppError(403, "LESSON_LOCKED", "Finish the earlier lessons first");
  // idempotent: completing twice keeps the first timestamp
  await query("INSERT INTO lesson_progress (user_id, lesson_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [user.id, lessonId]);
  const certificate = await issueIfEligible(user.id, course_id);
  const path = await pathFor(user.id, course_id);
  return { lesson_id: lessonId, course_id, percent: path.percent, certificate };
}
