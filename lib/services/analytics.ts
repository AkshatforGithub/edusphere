import { query } from "../db";
import { forbidden, notFound } from "../errors";
import { riskReasons } from "../risk";
import { requireRole, type User } from "../user";
import { pathFor } from "./progress";

const DAY = 86_400_000;
const days = (from: string | Date | null, to = Date.now()) => (from ? Math.floor((to - new Date(from).getTime()) / DAY) : 0);

/** Course owners see their own course; admins see any. */
export async function courseAnalytics(user: User, courseId: number) {
  requireRole(user, "author", "instructor", "admin");
  const [course] = await query<{ id: number; title: string; owner_id: string }>("SELECT id, title, owner_id FROM courses WHERE id = $1", [courseId]);
  if (!course) throw notFound("Course not found");
  if (user.role !== "admin" && course.owner_id !== user.id) throw forbidden("You can only see analytics for your own courses");

  const learners = await query<{ user_id: string; name: string; enrolled_at: string; last_activity: string | null; certified: boolean }>(
    `SELECT e.user_id, u.name, e.created_at AS enrolled_at,
            GREATEST(
              (SELECT MAX(lp.completed_at) FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id JOIN topics t ON t.id = l.topic_id
                WHERE lp.user_id = e.user_id AND t.course_id = e.course_id),
              (SELECT MAX(at.started_at) FROM attempts at JOIN assessments a ON a.id = at.assessment_id JOIN topics t ON t.id = a.topic_id
                WHERE at.user_id = e.user_id AND t.course_id = e.course_id),
              (SELECT MAX(s.submitted_at) FROM submissions s JOIN assignments a ON a.id = s.assignment_id JOIN topics t ON t.id = a.topic_id
                WHERE s.user_id = e.user_id AND t.course_id = e.course_id)
            ) AS last_activity,
            EXISTS (SELECT 1 FROM certificates c WHERE c.user_id = e.user_id AND c.course_id = e.course_id) AS certified
       FROM enrollments e JOIN users u ON u.id = e.user_id WHERE e.course_id = $1 ORDER BY u.name`,
    [courseId],
  );
  const failed = await query<{ user_id: string; failed: number }>(
    `SELECT at.user_id, COUNT(*) FILTER (WHERE NOT at.passed)::int AS failed
       FROM attempts at JOIN assessments a ON a.id = at.assessment_id JOIN topics t ON t.id = a.topic_id
      WHERE t.course_id = $1 AND at.status = 'graded'
      GROUP BY at.user_id, at.assessment_id HAVING bool_or(at.passed) IS NOT TRUE`,
    [courseId],
  );
  const scores = await query<{ user_id: string; avg: number | null }>(
    `SELECT x.user_id, ROUND(AVG(x.best))::int AS avg FROM (
       SELECT at.user_id, at.assessment_id, MAX(at.percent) AS best FROM attempts at
         JOIN assessments a ON a.id = at.assessment_id JOIN topics t ON t.id = a.topic_id
        WHERE t.course_id = $1 AND at.status = 'graded' GROUP BY at.user_id, at.assessment_id) x GROUP BY x.user_id`,
    [courseId],
  );
  const [deadline] = await query<{ due_at: string | null }>(
    `SELECT MIN(d) AS due_at FROM (
       SELECT a.due_at AS d FROM assessments a JOIN topics t ON t.id = a.topic_id WHERE t.course_id = $1 AND a.due_at > now()
       UNION ALL
       SELECT s.due_at FROM assignments s JOIN topics t ON t.id = s.topic_id WHERE t.course_id = $1 AND s.due_at > now()) x`,
    [courseId],
  );
  const daysToDeadline = deadline?.due_at ? Math.ceil((new Date(deadline.due_at).getTime() - Date.now()) / DAY) : null;
  const failedBy = new Map<string, number>();
  for (const f of failed) failedBy.set(f.user_id, (failedBy.get(f.user_id) ?? 0) + f.failed);
  const scoreBy = new Map(scores.map((s) => [s.user_id, s.avg]));

  const rows = await Promise.all(
    learners.map(async (l) => {
      const path = await pathFor(l.user_id, courseId);
      const reasons = riskReasons({
        percent: path.percent,
        daysEnrolled: days(l.enrolled_at),
        daysSinceActivity: days(l.last_activity ?? l.enrolled_at),
        failedAttemptsWithoutPass: failedBy.get(l.user_id) ?? 0,
        daysToNextDeadline: daysToDeadline,
      });
      return {
        user_id: l.user_id,
        name: l.name,
        percent: path.percent,
        avg_score: scoreBy.get(l.user_id) ?? null,
        last_activity: l.last_activity,
        certified: l.certified,
        at_risk: reasons.length > 0,
        reasons,
      };
    }),
  );

  const n = rows.length;
  const scored = rows.filter((r) => r.avg_score !== null);
  return {
    course_id: course.id,
    title: course.title,
    enrolled: n,
    completed: rows.filter((r) => r.certified).length,
    completion_rate: n ? Math.round((rows.filter((r) => r.certified).length / n) * 100) : 0,
    avg_progress: n ? Math.round(rows.reduce((s, r) => s + r.percent, 0) / n) : 0,
    avg_score: scored.length ? Math.round(scored.reduce((s, r) => s + (r.avg_score ?? 0), 0) / scored.length) : null,
    at_risk: rows.filter((r) => r.at_risk).length,
    next_deadline_days: daysToDeadline,
    learners: rows,
  };
}

/** Platform summary for admins, or a builder's own courses. */
export async function overview(user: User) {
  requireRole(user, "author", "instructor", "admin");
  const courses = await query<{ id: number; title: string }>(
    user.role === "admin" ? "SELECT id, title FROM courses ORDER BY id" : "SELECT id, title FROM courses WHERE owner_id = $1 ORDER BY id",
    user.role === "admin" ? [] : [user.id],
  );
  const perCourse = await Promise.all(courses.map((c) => courseAnalytics(user, c.id)));
  const [totals] = await query<{ learners: number; enrollments: number; certificates: number; pending_reviews: number; revenue_cents: number }>(
    `SELECT (SELECT COUNT(*) FROM users WHERE role = 'learner')::int AS learners,
            (SELECT COUNT(*) FROM enrollments)::int AS enrollments,
            (SELECT COUNT(*) FROM certificates)::int AS certificates,
            (SELECT COUNT(*) FROM submissions WHERE status = 'submitted')::int AS pending_reviews,
            (SELECT COALESCE(SUM(amount_cents), 0) FROM payments WHERE status = 'succeeded')::int AS revenue_cents`,
  );
  return {
    totals: user.role === "admin" ? totals : null,
    courses: perCourse.map(({ learners, ...c }) => ({ ...c, at_risk_learners: learners.filter((l) => l.at_risk).map((l) => l.name) })),
  };
}
