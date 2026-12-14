import { z } from "zod";
import { audit, notify } from "../audit";
import { query, tx } from "../db";
import { AppError, badRequest, conflict, forbidden, notFound } from "../errors";
import { sandboxCharge } from "../payments";
import { requireRole, type User } from "../user";
import { parse } from "../validate";
import { pathFor } from "./progress";

const enrollInput = z
  .object({
    card: z.string().trim().max(30).optional(),
    idempotency_key: z.string().trim().min(8).max(100).optional(),
  })
  .default({});

export async function enroll(user: User, courseId: number, input: unknown) {
  requireRole(user, "learner");
  const data = parse(enrollInput, input ?? {});
  const [course] = await query<{ id: number; title: string; price_cents: number; published: boolean; prerequisite_course_id: number | null; prereq_title: string | null }>(
    `SELECT c.id, c.title, c.price_cents, c.published, c.prerequisite_course_id, p.title AS prereq_title
       FROM courses c LEFT JOIN courses p ON p.id = c.prerequisite_course_id WHERE c.id = $1`,
    [courseId],
  );
  if (!course || !course.published) throw notFound("Course not found");

  if (course.prerequisite_course_id) {
    const [cert] = await query("SELECT 1 FROM certificates WHERE user_id = $1 AND course_id = $2", [user.id, course.prerequisite_course_id]);
    if (!cert) throw new AppError(403, "PREREQUISITE", `Complete "${course.prereq_title}" first`);
  }

  if (course.price_cents > 0) {
    if (!data.idempotency_key) throw badRequest("idempotency_key is required for paid courses");
    // replaying the same checkout returns the earlier result instead of charging again
    const [prior] = await query<{ status: string; course_id: number; user_id: string }>(
      "SELECT status, course_id, user_id FROM payments WHERE idempotency_key = $1",
      [data.idempotency_key],
    );
    if (prior) {
      if (prior.user_id !== user.id || prior.course_id !== courseId) throw conflict("KEY_REUSED", "Idempotency key already used");
      if (prior.status === "failed") throw new AppError(402, "PAYMENT_FAILED", "Payment was declined");
      return enrollmentFor(user, courseId, true);
    }
    const [existing] = await query("SELECT 1 FROM enrollments WHERE user_id = $1 AND course_id = $2", [user.id, courseId]);
    if (existing) throw conflict("ALREADY_ENROLLED", "You are already enrolled");
    if (!data.card) throw badRequest("card is required for paid courses");
    const charge = sandboxCharge(data.card, course.price_cents);
    return tx(async (c) => {
      const ins = await c.query(
        `INSERT INTO payments (user_id, course_id, amount_cents, status, idempotency_key) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
        [user.id, courseId, course.price_cents, charge.status, data.idempotency_key],
      );
      if (!ins.rowCount) throw conflict("DUPLICATE_REQUEST", "This checkout is already being processed");
      if (charge.status === "failed") {
        await audit(user.id, "payment.failed", "course", courseId, { reason: charge.reason }, c);
        // keep the failed payment record, but report the failure
        return { payment_failed: charge.reason };
      }
      await insertEnrollment(user, course, c);
      await audit(user.id, "payment.succeeded", "course", courseId, { amount_cents: course.price_cents }, c);
      return null;
    }).then(async (r) => {
      if (r?.payment_failed) throw new AppError(402, "PAYMENT_FAILED", r.payment_failed);
      return enrollmentFor(user, courseId, false);
    });
  }

  await tx((c) => insertEnrollment(user, course, c));
  return enrollmentFor(user, courseId, false);
}

async function insertEnrollment(user: User, course: { id: number; title: string }, c: Parameters<Parameters<typeof tx>[0]>[0]) {
  const res = await c.query(
    "INSERT INTO enrollments (user_id, course_id) VALUES ($1, $2) ON CONFLICT (user_id, course_id) DO NOTHING RETURNING id",
    [user.id, course.id],
  );
  if (!res.rowCount) throw conflict("ALREADY_ENROLLED", "You are already enrolled");
  await notify(user.id, "enrollment", `You enrolled in ${course.title}`, c);
  await audit(user.id, "enrollment.create", "course", course.id, {}, c);
}

async function enrollmentFor(user: User, courseId: number, replayed: boolean) {
  const [row] = await query<{ id: number; course_id: number; status: string; created_at: string }>(
    "SELECT id, course_id, status, created_at FROM enrollments WHERE user_id = $1 AND course_id = $2",
    [user.id, courseId],
  );
  if (!row) throw notFound("Enrollment not found");
  return { ...row, replayed };
}

export async function myEnrollments(user: User) {
  if (user.role !== "learner") throw forbidden("Only learners have enrollments");
  const rows = await query<{ course_id: number; title: string; category: string; status: string; created_at: string; certificate_code: string | null }>(
    `SELECT e.course_id, c.title, c.category, e.status, e.created_at, cert.code AS certificate_code
       FROM enrollments e JOIN courses c ON c.id = e.course_id
       LEFT JOIN certificates cert ON cert.user_id = e.user_id AND cert.course_id = e.course_id
      WHERE e.user_id = $1 ORDER BY e.created_at DESC`,
    [user.id],
  );
  return Promise.all(
    rows.map(async (r) => {
      const path = await pathFor(user.id, r.course_id);
      const total = path.lessons.size;
      const done = [...path.lessons.values()].filter((s) => s === "done").length;
      const nextLesson = [...path.lessons.entries()].find(([, s]) => s === "available")?.[0] ?? null;
      return { ...r, percent: path.percent, lessons_done: done, lessons_total: total, next_lesson_id: nextLesson };
    }),
  );
}
