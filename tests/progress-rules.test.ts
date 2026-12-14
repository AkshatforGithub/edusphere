import { describe, expect, it } from "vitest";
import { computePath, type LearnerState } from "@/lib/progress-rules";

const topics = [
  { id: 1, lessons: [1, 2], assessments: [], assignments: [] },
  { id: 2, lessons: [3, 4], assessments: [10], assignments: [20] },
  { id: 3, lessons: [5], assessments: [], assignments: [] },
];
const state = (p: Partial<LearnerState> = {}): LearnerState => ({
  completedLessons: new Set(),
  passedAssessments: new Set(),
  assignments: new Map(),
  ...p,
});

describe("unlock rules", () => {
  it("opens only the first lesson for a new learner", () => {
    const path = computePath(topics, state());
    expect([...path.lessons.values()]).toEqual(["available", "locked", "locked", "locked", "locked"]);
    expect(path.assessments.get(10)).toBe("locked");
    expect(path.percent).toBe(0);
  });

  it("keeps a lesson locked even if a later one was somehow completed", () => {
    const path = computePath(topics, state({ completedLessons: new Set([3]) }));
    expect(path.lessons.get(1)).toBe("available");
    expect(path.lessons.get(4)).toBe("locked");
  });

  it("opens the quiz and assignment once the topic's lessons are done", () => {
    const path = computePath(topics, state({ completedLessons: new Set([1, 2, 3, 4]) }));
    expect(path.assessments.get(10)).toBe("available");
    expect(path.assignments.get(20)).toBe("available");
    expect(path.lessons.get(5)).toBe("locked");
  });

  it("unlocks the next topic only after the quiz is passed", () => {
    const path = computePath(topics, state({ completedLessons: new Set([1, 2, 3, 4]), passedAssessments: new Set([10]) }));
    expect(path.lessons.get(5)).toBe("available");
    expect(path.certificateEligible).toBe(false);
  });

  it("needs a passed assignment for the certificate", () => {
    const base = { completedLessons: new Set([1, 2, 3, 4, 5]), passedAssessments: new Set([10]) };
    expect(computePath(topics, state({ ...base, assignments: new Map([[20, "submitted"]]) })).certificateEligible).toBe(false);
    expect(computePath(topics, state({ ...base, assignments: new Map([[20, "failed"]]) })).assignments.get(20)).toBe("failed");
    const done = computePath(topics, state({ ...base, assignments: new Map([[20, "passed"]]) }));
    expect(done.certificateEligible).toBe(true);
    expect(done.percent).toBe(100);
  });

  it("handles an empty course", () => {
    expect(computePath([], state()).certificateEligible).toBe(false);
  });
});
