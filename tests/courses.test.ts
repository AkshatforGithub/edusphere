import { beforeAll, describe, expect, it } from "vitest";
import { hasDb, resetDb, users } from "./helpers";

describe.skipIf(!hasDb)("course hierarchy", async () => {
  const svc = await import("@/lib/services/courses");
  beforeAll(resetDb);

  it("learners only see published courses", async () => {
    const list = await svc.listCourses(users.alex);
    expect(list.map((c) => c.title)).not.toContain("Statistics Refresher");
    await expect(svc.getOutline(users.alex, 5)).rejects.toMatchObject({ status: 404 });
  });

  it("owners see their drafts", async () => {
    const mine = await svc.listCourses(users.omar, { mine: true });
    expect(mine.map((c) => c.id).sort()).toEqual([1, 4, 5]);
  });

  it("returns the outline without answer keys or lesson bodies", async () => {
    const outline = await svc.getOutline(users.alex, 1);
    expect(outline.topics).toHaveLength(2);
    expect(outline.topics[1].lessons.map((l) => l.position)).toEqual([1, 2, 3]);
    expect(outline.topics[1].assessments[0].question_count).toBe(4);
    expect(JSON.stringify(outline)).not.toContain("correct_index");
    expect(JSON.stringify(outline)).not.toContain("pandas read_csv");
  });

  it("builds a course end to end and records history", async () => {
    const course = await svc.createCourse(users.omar, { title: "Data Viz 101", category: "Data" });
    expect(course.published).toBe(false);
    const topic = await svc.addTopic(users.omar, course.id, { title: "Charts" });
    const [l1, l2] = await Promise.all([
      svc.addLesson(users.omar, topic.id, { title: "Bar charts" }),
      svc.addLesson(users.omar, topic.id, { title: "Line charts" }),
    ]);
    expect([l1.position, l2.position].sort()).toEqual([1, 2]);
    await svc.addAssessment(users.omar, topic.id, {
      title: "Chart quiz",
      questions: [{ prompt: "Best chart for trends?", options: ["Pie", "Line"], correct_index: 1 }],
    });
    await svc.addAssignment(users.omar, topic.id, { title: "Make a chart", rubric: [{ criterion: "Clarity", max: 5 }] });
    await svc.updateCourse(users.omar, course.id, { published: true });
    const history = await svc.courseHistory(users.omar, course.id);
    expect(history.map((h) => (h as { action: string }).action)).toContain("course.update");
    expect(history.length).toBeGreaterThanOrEqual(6);
  });

  it("blocks learners and non-owners from editing", async () => {
    await expect(svc.createCourse(users.alex, { title: "Hack" })).rejects.toMatchObject({ status: 403 });
    await expect(svc.updateCourse(users.maya, 1, { title: "Taken over" })).rejects.toMatchObject({ status: 403 });
    await expect(svc.updateCourse(users.admin, 1, { title: "Intro to Data Science" })).resolves.toBeTruthy();
  });

  it("rejects invalid input", async () => {
    await expect(svc.createCourse(users.omar, { title: "x" })).rejects.toMatchObject({ status: 400 });
    await expect(
      svc.addAssessment(users.omar, 1, { title: "Bad", questions: [{ prompt: "Pick", options: ["a", "b"], correct_index: 5 }] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(svc.updateCourse(users.omar, 1, { owner_id: "omar" })).rejects.toMatchObject({ status: 400 });
  });
});

describe.skipIf(!hasDb)("course patch", async () => {
  const svc = await import("@/lib/services/courses");
  it("only changes the fields that are sent", async () => {
    const before = await svc.getOutline(users.omar, 4);
    const after = await svc.updateCourse(users.omar, 4, { title: "ML Primer" });
    expect(after.title).toBe("ML Primer");
    expect(after.description).toBe(before.description);
    expect(after.category).toBe(before.category);
    expect(after.prerequisite_course_id).toBe(1);
  });
});
