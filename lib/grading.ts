/** Deterministic grading. Pure functions so they can be unit-tested and reused for re-evaluation. */

export type KeyedQuestion = { id: number; correct_index: number; points: number; option_count: number };

export class GradingInputError extends Error {}

export function gradeMcq(questions: KeyedQuestion[], answers: unknown) {
  if (!Array.isArray(answers) || answers.length !== questions.length) {
    throw new GradingInputError(`Expected ${questions.length} answers`);
  }
  let score = 0;
  let max = 0;
  const results = questions.map((q, i) => {
    const a = answers[i];
    if (a !== null && (!Number.isInteger(a) || (a as number) < 0 || (a as number) >= q.option_count)) {
      throw new GradingInputError(`Answer ${i + 1} is not a valid option`);
    }
    max += q.points;
    const correct = a === q.correct_index;
    if (correct) score += q.points;
    return { question_id: q.id, correct };
  });
  const percent = max ? Math.round((score / max) * 100) : 0;
  return { score, max, percent, results };
}

export type RubricItem = { criterion: string; max: number };

/** Sum rubric scores; every criterion must be scored within its range. */
export function aggregateRubric(rubric: RubricItem[], scores: unknown, passPercent: number) {
  if (!Array.isArray(scores) || scores.length !== rubric.length) {
    throw new GradingInputError(`Expected ${rubric.length} rubric scores`);
  }
  let total = 0;
  let max = 0;
  rubric.forEach((r, i) => {
    const s = scores[i];
    if (!Number.isInteger(s) || (s as number) < 0 || (s as number) > r.max) {
      throw new GradingInputError(`${r.criterion} must be between 0 and ${r.max}`);
    }
    total += s as number;
    max += r.max;
  });
  const percent = max ? Math.round((total / max) * 100) : 0;
  return { total, max, percent, passed: percent >= passPercent };
}
