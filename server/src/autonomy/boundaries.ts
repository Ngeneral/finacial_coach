import type { ActionBoundary, ReconciledBaselineProfile } from "../models/types.js";

/**
 * Section 6 boundary design. The primary boundary is percentage-based (of
 * income or discretionary flow), personalized per user — consistent with
 * the relative-threshold principle in Section 5. A hard absolute-dollar
 * ceiling always applies as a backstop regardless of what the percentage
 * math would otherwise allow.
 */

export function estimateMonthlyIncome(profile: ReconciledBaselineProfile): number {
  const multiplier: Record<string, number> = { weekly: 4.33, biweekly: 2.17, semimonthly: 2, monthly: 1, irregular: 1 };
  return profile.cashFlow.incomeSources.reduce(
    (sum, s) => sum + s.amount.value * (multiplier[s.regularity.value] ?? 1),
    0
  );
}

export function estimateMonthlyDiscretionaryFlow(profile: ReconciledBaselineProfile): number {
  return profile.cashFlow.discretionaryMonthlyTotal.value;
}

/** A reasonable default boundary a user can then tighten/loosen explicitly. */
export function defaultBoundaryFor(
  profile: ReconciledBaselineProfile,
  percentageOf: ActionBoundary["percentageOf"],
  percentageLimit: number,
  namedGoalId?: string
): ActionBoundary {
  const base = percentageOf === "income" ? estimateMonthlyIncome(profile) : estimateMonthlyDiscretionaryFlow(profile);
  // Hard ceiling backstop: never more than a conservative absolute cap even
  // if the percentage math would allow more.
  const hardDollarCeiling = Math.min(Math.round(base * percentageLimit * 3), 2000);
  return { percentageOf, percentageLimit, hardDollarCeiling, namedGoalId };
}

export interface BoundaryCheckResult {
  allowed: boolean;
  reason: string;
  percentageLimitAmount: number;
}

export function validateAgainstBoundary(
  profile: ReconciledBaselineProfile,
  boundary: ActionBoundary,
  amountCents: number
): BoundaryCheckResult {
  const amount = amountCents / 100;
  const base = boundary.percentageOf === "income" ? estimateMonthlyIncome(profile) : estimateMonthlyDiscretionaryFlow(profile);
  const percentageLimitAmount = base * boundary.percentageLimit;

  if (amount > boundary.hardDollarCeiling) {
    return {
      allowed: false,
      reason: `$${amount.toFixed(2)} exceeds the hard ceiling of $${boundary.hardDollarCeiling} — this always applies, regardless of the percentage math.`,
      percentageLimitAmount,
    };
  }

  if (amount > percentageLimitAmount) {
    return {
      allowed: false,
      reason: `$${amount.toFixed(2)} exceeds ${boundary.percentageLimit * 100}% of ${boundary.percentageOf.replace("_", " ")} ($${percentageLimitAmount.toFixed(2)}).`,
      percentageLimitAmount,
    };
  }

  return { allowed: true, reason: "Within boundary.", percentageLimitAmount };
}
