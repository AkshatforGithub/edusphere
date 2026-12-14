import { beforeAll, describe, expect, it } from "vitest";
import { hasDb, resetDb, users } from "./helpers";

describe.skipIf(!hasDb)("assessment attempts", async () => {
  const svc = await import("@/lib/services/assessments");
  const { completeLesson } = await import("@/lib/services/progress");
  const { query } = await import("@/lib/db");
  beforeAll(resetDb);

  it("keeps the quiz locked until the lessons are done", async () => {
    const view = await svc.getAssessment(users.alex, 1);
    expect(view.status).toBe("locked");
    expect(view.questions).toEqual([]);
    await expect(svc.startAttempt(users.alex, 1)).rejects.toMatchObject({ code: "ASSESSMENT_LOCKED" });
  });

  it("never sends the answer key", async () => {
    await completeLesson(users.alex, 6);
    const view = await svc.getAssessment(users.alex, 1);
    expect(view.status).toBe("available");
    expect(JSON.stringify(view)).not.toContain("correct_index");
  });

  it("grades on the server and resumes an open attempt", async () => {
    const a1 = await svc.startAttempt(users.alex, 1);
    const again = await svc.startAttempt(users.alex, 1);
    expect(again.attempt_id).toBe(a1.attempt_id);
    expect(again.resumed).toBe(true);
    const r = await svc.submitAttempt(users.alex, a1.attempt_id, { answers: [1, 0, 0, 0] });
    expect(r).toMatchObject({ score: 2, percent: 50, passed: false });
    await expect(svc.submitAttempt(users.alex, a1.attempt_id, { answers: [1, 1, 0, 1] })).rejects.toMatchObject({ code: "ALREADY_SUBMITTED" });
  });

  it("does not let another learner submit your attempt", async () => {
    const a = await svc.startAttempt(users.alex, 1);
    await expect(svc.submitAttempt(users.sam, a.attempt_id, { answers: [1, 1, 0, 1] })).rejects.toMatchObject({ status: 404 });
    await expect(svc.submitAttempt(users.alex, a.attempt_id, { answers: [1, 1] })).rejects.toMatchObject({ status: 400 });
    await svc.submitAttempt(users.alex, a.attempt_id, { answers: [0, 0, 0, 0] });
  });

  it("enforces the attempt limit, even under parallel starts", async () => {
    const results = await Promise.allSettled([svc.startAttempt(users.alex, 1), svc.startAttempt(users.alex, 1)]);
    const ok = results.filter((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ attempt_id: number }>[];
    expect(new Set(ok.map((r) => r.value.attempt_id)).size).toBe(1);
    await svc.submitAttempt(users.alex, ok[0].value.attempt_id, { answers: [0, 0, 0, 0] });
    await expect(svc.startAttempt(users.alex, 1)).rejects.toMatchObject({ code: "ATTEMPT_LIMIT" });
    const [{ n }] = await query<{ n: number }>("SELECT COUNT(*)::int AS n FROM attempts WHERE user_id = 'alex' AND assessment_id = 1");
    expect(n).toBe(3);
  });

  it("blocks retaking a passed quiz", async () => {
    await expect(svc.startAttempt(users.sam, 1)).rejects.toMatchObject({ code: "ALREADY_PASSED" });
  });

  it("rejects attempts after the deadline", async () => {
    await query("UPDATE assessments SET due_at = now() - interval '1 hour' WHERE id = 2");
    await query("INSERT INTO enrollments (user_id, course_id) VALUES ('jo', 2)");
    await query("INSERT INTO lesson_progress (user_id, lesson_id) VALUES ('jo', 7), ('jo', 8), ('jo', 9)");
    await expect(svc.startAttempt(users.jo, 2)).rejects.toMatchObject({ code: "DEADLINE_PASSED" });
  });

  it("re-evaluates graded attempts when an answer key is fixed", async () => {
    // Lin answered [1, 0, 1, 3] on attempt 2. Make question 2's key 0 so that answer becomes correct.
    const [q] = await query<{ id: number }>("SELECT id FROM questions WHERE assessment_id = 1 AND position = 2");
    await expect(svc.correctAnswerKey(users.maya, q.id, { correct_index: 0 })).rejects.toMatchObject({ status: 403 });
    const r = await svc.correctAnswerKey(users.omar, q.id, { correct_index: 0 });
    expect(r.version).toBe(2);
    const lin = r.changed.filter((c) => c.user_id === "lin").map((c) => [c.from, c.to]);
    expect(lin).toEqual(expect.arrayContaining([[0, 25], [25, 50]]));
    const [history] = await query<{ action: string }>("SELECT action FROM audit_log WHERE action = 'assessment.regrade'");
    expect(history).toBeTruthy();
  });
});
