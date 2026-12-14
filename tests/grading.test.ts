import { describe, expect, it } from "vitest";
import { aggregateRubric, gradeMcq } from "@/lib/grading";

const qs = [
  { id: 1, correct_index: 1, points: 1, option_count: 4 },
  { id: 2, correct_index: 0, points: 2, option_count: 3 },
];

describe("mcq grading", () => {
  it("scores weighted answers", () => {
    expect(gradeMcq(qs, [1, 0])).toMatchObject({ score: 3, max: 3, percent: 100 });
    expect(gradeMcq(qs, [1, 2])).toMatchObject({ score: 1, percent: 33 });
    expect(gradeMcq(qs, [null, null]).score).toBe(0);
  });
  it("rejects malformed answers", () => {
    expect(() => gradeMcq(qs, [1])).toThrow("Expected 2 answers");
    expect(() => gradeMcq(qs, [1, 3])).toThrow("not a valid option");
    expect(() => gradeMcq(qs, [1.5, 0])).toThrow();
    expect(() => gradeMcq(qs, "1,0")).toThrow();
  });
  it("is fast enough for a large cohort", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ id: i, correct_index: i % 4, points: 1, option_count: 4 }));
    const answers = many.map((q) => q.correct_index);
    const t = performance.now();
    for (let i = 0; i < 10000; i++) gradeMcq(many, answers);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});

describe("rubric aggregation", () => {
  const rubric = [{ criterion: "Data", max: 5 }, { criterion: "Insight", max: 5 }];
  it("sums and applies the pass mark", () => {
    expect(aggregateRubric(rubric, [4, 3], 60)).toEqual({ total: 7, max: 10, percent: 70, passed: true });
    expect(aggregateRubric(rubric, [2, 3], 60).passed).toBe(false);
  });
  it("rejects scores out of range", () => {
    expect(() => aggregateRubric(rubric, [6, 3], 60)).toThrow("Data must be between 0 and 5");
    expect(() => aggregateRubric(rubric, [1], 60)).toThrow();
  });
});
