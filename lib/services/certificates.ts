import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { audit, notify } from "../audit";
import { pool, query } from "../db";
import { AppError, notFound } from "../errors";
import { requireRole, type User } from "../user";
import { pathFor, requireEnrollment } from "./progress";

type Db = Pick<PoolClient, "query">;

/**
 * The only place certificates are created. Re-checks the whole learning path on the server,
 * so no client request can mint one. Safe to call repeatedly.
 */
export async function issueIfEligible(userId: string, courseId: number, db: Db = pool) {
  const path = await pathFor(userId, courseId, db);
  if (!path.certificateEligible) return null;
  const code = `ES-${randomBytes(3).toString("hex").toUpperCase()}`;
  const ins = await db.query(
    `INSERT INTO certificates (code, user_id, course_id) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, course_id) DO NOTHING RETURNING code, issued_at`,
    [code, userId, courseId],
  );
  if (!ins.rowCount) return null;
  await db.query("UPDATE enrollments SET status = 'completed' WHERE user_id = $1 AND course_id = $2", [userId, courseId]);
  const { rows } = await db.query("SELECT title FROM courses WHERE id = $1", [courseId]);
  await notify(userId, "certificate", `Certificate issued for ${rows[0].title}`, db);
  await audit(null, "certificate.issue", "certificate", ins.rows[0].code, { user_id: userId, course_id: courseId }, db);
  return ins.rows[0] as { code: string; issued_at: string };
}

/** Learner asks for their certificate: granted only if the server agrees they are eligible. */
export async function claimCertificate(user: User, courseId: number) {
  requireRole(user, "learner");
  await requireEnrollment(user, courseId);
  await issueIfEligible(user.id, courseId);
  const [cert] = await query("SELECT code, issued_at FROM certificates WHERE user_id = $1 AND course_id = $2", [user.id, courseId]);
  if (!cert) throw new AppError(403, "NOT_ELIGIBLE", "Complete every lesson, quiz and assignment first");
  return cert;
}

export async function myCertificates(user: User) {
  return query(
    `SELECT cert.code, cert.issued_at, c.id AS course_id, c.title AS course_title, c.category, o.name AS instructor
       FROM certificates cert JOIN courses c ON c.id = cert.course_id JOIN users o ON o.id = c.owner_id
      WHERE cert.user_id = $1 ORDER BY cert.issued_at DESC`,
    [user.id],
  );
}

/** Public verification by code. */
export async function verifyCertificate(code: string) {
  const [cert] = await query(
    `SELECT cert.code, cert.issued_at, u.name AS learner, c.title AS course_title
       FROM certificates cert JOIN users u ON u.id = cert.user_id JOIN courses c ON c.id = cert.course_id
      WHERE cert.code = $1`,
    [code.toUpperCase()],
  );
  if (!cert) throw notFound("No certificate with that code");
  return cert;
}

export async function revokeCertificate(user: User, code: string, reason: string) {
  requireRole(user, "admin");
  const del = await query<{ user_id: string; course_id: number }>("DELETE FROM certificates WHERE code = $1 RETURNING user_id, course_id", [code]);
  if (!del[0]) throw notFound("No certificate with that code");
  await query("UPDATE enrollments SET status = 'active' WHERE user_id = $1 AND course_id = $2", [del[0].user_id, del[0].course_id]);
  await audit(user.id, "certificate.revoke", "certificate", code, { ...del[0], reason });
  await notify(del[0].user_id, "certificate", `Certificate ${code} was revoked: ${reason}`);
  return { revoked: code };
}
