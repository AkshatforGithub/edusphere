import { beforeAll, describe, expect, it } from "vitest";
import { hasDb, resetDb, users } from "./helpers";

const report = "Cleaned the data, removed duplicates and found three clear insights about sales.";

describe.skipIf(!hasDb)("assignments and grading", async () => {
  const svc = await import("@/lib/services/assignments");
  const { query } = await import("@/lib/db");
  beforeAll(resetDb);

  it("locks the assignment until the topic's lessons are done", async () => {
    await expect(svc.submitAssignment(users.alex, 1, { content: report })).rejects.toMatchObject({ code: "ASSIGNMENT_LOCKED" });
  });

  it("validates the submission", async () => {
    await expect(svc.submitAssignment(users.lin, 1, { content: "too short" })).rejects.toMatchObject({ status: 400 });
    await expect(svc.submitAssignment(users.lin, 1, { content: report, file_url: "not a url" })).rejects.toMatchObject({ status: 400 });
  });

  it("treats a repeated identical submit as a no-op", async () => {
    const first = await svc.submitAssignment(users.lin, 1, { content: report });
    const again = await svc.submitAssignment(users.lin, 1, { content: report });
    expect(again).toMatchObject({ id: first.id, duplicate: true });
    await expect(svc.submitAssignment(users.lin, 1, { content: report + " edited" })).rejects.toMatchObject({ code: "ALREADY_SUBMITTED" });
  });

  it("shows the queue only to graders", async () => {
    await expect(svc.gradingQueue(users.alex)).rejects.toMatchObject({ status: 403 });
    const queue = await svc.gradingQueue(users.grace);
    expect(queue.length).toBe(2);
    expect(await svc.gradingQueue(users.maya)).toHaveLength(0); // course 1 belongs to omar
  });

  it("learners and other instructors cannot grade", async () => {
    const [sub] = await query<{ id: number }>("SELECT id FROM submissions WHERE user_id = 'sam'");
    await expect(svc.gradeSubmission(users.sam, sub.id, { scores: [5, 5, 5, 5], feedback: "great" })).rejects.toMatchObject({ status: 403 });
    await expect(svc.gradeSubmission(users.maya, sub.id, { scores: [5, 5, 5, 5], feedback: "great" })).rejects.toMatchObject({ status: 403 });
    await expect(svc.gradeSubmission(users.grace, sub.id, { scores: [9, 5, 5, 5], feedback: "great" })).rejects.toMatchObject({ status: 400 });
  });

  it("grading the last item issues the certificate once", async () => {
    const [sub] = await query<{ id: number }>("SELECT id FROM submissions WHERE user_id = 'sam'");
    const r = await svc.gradeSubmission(users.grace, sub.id, { scores: [4, 4, 3, 4], feedback: "Solid work" });
    expect(r).toMatchObject({ total: 15, max: 20, passed: true, regrade: false });
    expect(r.certificate?.code).toMatch(/^ES-[0-9A-F]{6}$/);
    const again = await svc.gradeSubmission(users.grace, sub.id, { scores: [5, 4, 3, 4], feedback: "Bumped data loading" });
    expect(again.regrade).toBe(true);
    expect(again.certificate).toBeNull();
    const [{ n }] = await query<{ n: number }>("SELECT COUNT(*)::int AS n FROM certificates WHERE user_id = 'sam'");
    expect(n).toBe(1);
    const [log] = await query<{ detail: { from: number; to: number } }>("SELECT detail FROM audit_log WHERE action = 'submission.regrade'");
    expect(log.detail).toMatchObject({ from: 15, to: 16 });
  });

  it("a failed submission can be resubmitted", async () => {
    const [sub] = await query<{ id: number }>("SELECT id FROM submissions WHERE user_id = 'lin'");
    const r = await svc.gradeSubmission(users.grace, sub.id, { scores: [1, 1, 1, 1], feedback: "Needs more depth" });
    expect(r.passed).toBe(false);
    const again = await svc.submitAssignment(users.lin, 1, { content: report + " Now with charts." });
    expect(again).toMatchObject({ id: sub.id, duplicate: false });
  });
});

describe.skipIf(!hasDb)("certificates", async () => {
  const certs = await import("@/lib/services/certificates");
  const { query } = await import("@/lib/db");

  it("refuses to issue a certificate early", async () => {
    await expect(certs.claimCertificate(users.alex, 1)).rejects.toMatchObject({ code: "NOT_ELIGIBLE" });
    await expect(certs.claimCertificate(users.alex, 2)).rejects.toMatchObject({ code: "NOT_ENROLLED" });
  });

  it("verifies codes publicly and lets admins revoke", async () => {
    await expect(certs.verifyCertificate("es-4f2a9c")).resolves.toMatchObject({ learner: "Alex Rivera" });
    await expect(certs.verifyCertificate("ES-000000")).rejects.toMatchObject({ status: 404 });
    await expect(certs.revokeCertificate(users.alex, "ES-4F2A9C", "x")).rejects.toMatchObject({ status: 403 });
    await certs.revokeCertificate(users.admin, "ES-4F2A9C", "Issued in error");
    expect(await query("SELECT 1 FROM certificates WHERE code = 'ES-4F2A9C'")).toHaveLength(0);
    // still eligible, so claiming re-issues with a new code
    const again = await certs.claimCertificate(users.alex, 3);
    expect(again.code).not.toBe("ES-4F2A9C");
  });
});
