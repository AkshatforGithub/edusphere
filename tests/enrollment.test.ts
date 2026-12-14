import { beforeAll, describe, expect, it } from "vitest";
import { hasDb, resetDb, users } from "./helpers";

describe.skipIf(!hasDb)("enrollment and progress", async () => {
  const { enroll, myEnrollments } = await import("@/lib/services/enrollment");
  const progress = await import("@/lib/services/progress");
  const { query } = await import("@/lib/db");
  beforeAll(resetDb);

  it("enrolls in a free course once", async () => {
    const e = await enroll(users.jo, 3, {});
    expect(e.course_id).toBe(3);
    await expect(enroll(users.jo, 3, {})).rejects.toMatchObject({ status: 409, code: "ALREADY_ENROLLED" });
  });

  it("only one of two parallel enrollments wins", async () => {
    const results = await Promise.allSettled([enroll(users.sam, 3, {}), enroll(users.sam, 3, {})]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("checks the prerequisite course", async () => {
    await expect(enroll(users.sam, 4, {})).rejects.toMatchObject({ status: 403, code: "PREREQUISITE" });
  });

  it("rejects staff, drafts and unknown courses", async () => {
    await expect(enroll(users.maya, 1, {})).rejects.toMatchObject({ status: 403 });
    await expect(enroll(users.alex, 5, {})).rejects.toMatchObject({ status: 404 });
    await expect(enroll(users.alex, 999, {})).rejects.toMatchObject({ status: 404 });
  });

  it("paid course: declined card, then success, then idempotent replay", async () => {
    await expect(enroll(users.alex, 2, { card: "4242424242424242" })).rejects.toMatchObject({ status: 400 });
    await expect(enroll(users.alex, 2, { card: "4000000000000002", idempotency_key: "key-declined-1" })).rejects.toMatchObject({
      status: 402,
    });
    const ok = await enroll(users.alex, 2, { card: "4242424242424242", idempotency_key: "key-success-1" });
    expect(ok.replayed).toBe(false);
    const again = await enroll(users.alex, 2, { card: "4242424242424242", idempotency_key: "key-success-1" });
    expect(again.replayed).toBe(true);
    const [{ n }] = await query<{ n: number }>("SELECT COUNT(*)::int AS n FROM payments WHERE user_id = 'alex' AND status = 'succeeded'");
    expect(n).toBe(1);
    await expect(enroll(users.sam, 2, { card: "4242424242424242", idempotency_key: "key-success-1" })).rejects.toMatchObject({
      code: "KEY_REUSED",
    });
  });

  it("serves only unlocked lessons and enforces order", async () => {
    await expect(progress.getLesson(users.alex, 7)).resolves.toMatchObject({ status: "available" });
    await expect(progress.getLesson(users.alex, 9)).rejects.toMatchObject({ code: "LESSON_LOCKED" });
    await expect(progress.completeLesson(users.alex, 9)).rejects.toMatchObject({ code: "LESSON_LOCKED" });
    await expect(progress.getLesson(users.lin, 7)).rejects.toMatchObject({ code: "NOT_ENROLLED" });
    const r = await progress.completeLesson(users.alex, 7);
    expect(r.percent).toBeGreaterThan(0);
    await progress.completeLesson(users.alex, 7); // idempotent
    await expect(progress.completeLesson(users.alex, 8)).resolves.toBeTruthy();
  });

  it("the quiz gates the next topic", async () => {
    const p = await progress.courseProgress(users.alex, 1);
    const t2 = p.topics[1];
    expect(t2.lessons.map((l) => l.status)).toEqual(["done", "done", "available"]);
    expect(t2.assessments[0].status).toBe("locked");
    expect(p.certificate).toBeNull();
  });

  it("lists enrollments with progress", async () => {
    const list = await myEnrollments(users.alex);
    const ds = list.find((e) => e.course_id === 1)!;
    expect(ds.lessons_done).toBe(5);
    expect(ds.next_lesson_id).toBe(6);
    expect(list.find((e) => e.course_id === 3)!.certificate_code).toBe("ES-4F2A9C");
  });
});
