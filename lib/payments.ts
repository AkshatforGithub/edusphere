/**
 * Sandbox payment provider. Deterministic so tests and demos are repeatable:
 * card numbers ending in 0002 are declined, anything else with 12-19 digits succeeds.
 */
export type ChargeResult = { status: "succeeded" | "failed"; reason?: string };

export function sandboxCharge(card: string, amountCents: number): ChargeResult {
  const digits = card.replace(/\s+/g, "");
  if (!/^\d{12,19}$/.test(digits)) return { status: "failed", reason: "Invalid card number" };
  if (amountCents <= 0) return { status: "failed", reason: "Nothing to charge" };
  if (digits.endsWith("0002")) return { status: "failed", reason: "Card declined" };
  return { status: "succeeded" };
}
