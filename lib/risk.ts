/** Transparent at-risk rules. Each rule that fires adds a readable reason. */
export type RiskInput = {
  percent: number;
  daysEnrolled: number;
  daysSinceActivity: number;
  failedAttemptsWithoutPass: number;
  daysToNextDeadline: number | null;
};

export const RISK_RULES = [
  { id: "inactive", text: "No activity for 7+ days", test: (r: RiskInput) => r.percent < 100 && r.daysSinceActivity >= 7 },
  { id: "slow", text: "Under 30% after 14+ days", test: (r: RiskInput) => r.percent < 30 && r.daysEnrolled >= 14 },
  { id: "failing", text: "2+ failed quiz attempts without a pass", test: (r: RiskInput) => r.failedAttemptsWithoutPass >= 2 },
  {
    id: "deadline",
    text: "Deadline within 3 days and under 50%",
    test: (r: RiskInput) => r.daysToNextDeadline !== null && r.daysToNextDeadline <= 3 && r.percent < 50,
  },
] as const;

export function riskReasons(input: RiskInput): string[] {
  return RISK_RULES.filter((rule) => rule.test(input)).map((rule) => rule.text);
}
