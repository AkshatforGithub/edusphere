import { beforeAll, describe, expect, it } from "vitest";
import { riskReasons } from "@/lib/risk";
import { hasDb, resetDb, users } from "./helpers";

describe("at-risk rules", () => {
  const ok = { percent: 60, daysEnrolled: 10, daysSinceActivity: 1, failedAttemptsWithoutPass: 0, daysToNextDeadline: 10 };
  it("flags nobody who is on track", () => expect(riskReasons(ok)).toEqual([]));
  it("explains each reason", () => {
    expect(riskReasons({ ...ok, daysSinceActivity: 9 })).toEqual(["No activity for 7+ days"]);
    expect(riskReasons({ ...ok, percent: 10, daysEnrolled: 20 })).toContain("Under 30% after 14+ days");
    expect(riskReasons({ ...ok, failedAttemptsWithoutPass: 2 })).toEqual(["2+ failed quiz attempts without a pass"]);
    expect(riskReasons({ ...ok, percent: 40, daysToNextDeadline: 2 })).toEqual(["Deadline within 3 days and under 50%"]);
  });
  it("does not flag finished learners as inactive", () => {
    expect(riskReasons({ ...ok, percent: 100, daysSinceActivity: 30 })).toEqual([]);
  });
});

describe.skipIf(!hasDb)("course analytics", async () => {
  const svc = await import("@/lib/services/analytics");
  const notes = await import("@/lib/services/notifications");
  beforeAll(resetDb);

  it("computes cohort numbers and at-risk learners from the seed", async () => {
    const a = await svc.courseAnalytics(users.omar, 1);
    expect(a.enrolled).toBe(4);
    const by = Object.fromEntries(a.learners.map((l) => [l.user_id, l]));
    expect(by.jo.at_risk).toBe(true);
    expect(by.jo.reasons).toContain("Under 30% after 14+ days");
    expect(by.lin.reasons).toContain("2+ failed quiz attempts without a pass");
    expect(by.sam.at_risk).toBe(false);
    expect(by.sam.avg_score).toBe(100);
  });

  it("is limited to owners and admins", async () => {
    await expect(svc.courseAnalytics(users.maya, 1)).rejects.toMatchObject({ status: 403 });
    await expect(svc.courseAnalytics(users.alex, 1)).rejects.toMatchObject({ status: 403 });
    const o = await svc.overview(users.admin);
    expect(o.totals?.learners).toBe(4);
    expect(o.courses).toHaveLength(5);
    expect((await svc.overview(users.maya)).totals).toBeNull();
  });

  it("lists and clears notifications", async () => {
    const list = await notes.listNotifications(users.alex);
    expect(list.some((n) => !n.read)).toBe(true);
    expect((await notes.markAllRead(users.alex)).marked).toBeGreaterThan(0);
    expect((await notes.listNotifications(users.alex)).every((n) => n.read)).toBe(true);
  });
});
