/** Pure unlock rules shared by the API and tests. No database access here. */

export type ItemStatus = "done" | "available" | "locked" | "submitted" | "failed";

export type TopicShape = {
  id: number;
  lessons: number[];
  assessments: number[];
  assignments: number[];
};

export type LearnerState = {
  completedLessons: Set<number>;
  passedAssessments: Set<number>;
  /** submitted = waiting for a grade */
  assignments: Map<number, "submitted" | "passed" | "failed">;
};

export type PathStatus = {
  lessons: Map<number, ItemStatus>;
  assessments: Map<number, ItemStatus>;
  assignments: Map<number, ItemStatus>;
  percent: number;
  certificateEligible: boolean;
};

/**
 * Lessons unlock one at a time in topic/position order. A topic's quizzes open once all of its
 * lessons (and everything before it) are complete, and an unpassed quiz keeps later topics locked.
 * Assignments open with the quiz but do not block later topics; they only gate the certificate.
 */
export function computePath(topics: TopicShape[], state: LearnerState): PathStatus {
  const lessons = new Map<number, ItemStatus>();
  const assessments = new Map<number, ItemStatus>();
  const assignments = new Map<number, ItemStatus>();
  let open = true;

  for (const topic of topics) {
    for (const id of topic.lessons) {
      if (state.completedLessons.has(id)) {
        lessons.set(id, "done");
      } else {
        lessons.set(id, open ? "available" : "locked");
        open = false;
      }
    }
    let quizzesPassed = true;
    for (const id of topic.assessments) {
      const passed = state.passedAssessments.has(id);
      assessments.set(id, passed ? "done" : open ? "available" : "locked");
      if (!passed) quizzesPassed = false;
    }
    for (const id of topic.assignments) {
      const s = state.assignments.get(id);
      if (!open) assignments.set(id, s === "passed" ? "done" : "locked");
      else if (s === "passed") assignments.set(id, "done");
      else if (s === "submitted") assignments.set(id, "submitted");
      else if (s === "failed") assignments.set(id, "failed");
      else assignments.set(id, "available");
    }
    if (!quizzesPassed) open = false;
  }

  const all = [...lessons.values(), ...assessments.values(), ...assignments.values()];
  const done = all.filter((s) => s === "done").length;
  const percent = all.length ? Math.round((done / all.length) * 100) : 0;
  return { lessons, assessments, assignments, percent, certificateEligible: all.length > 0 && done === all.length };
}
