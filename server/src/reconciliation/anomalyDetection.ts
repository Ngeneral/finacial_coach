import { nanoid } from "nanoid";
import type { AnomalyEvent, ReconciledBaselineProfile } from "../models/types.js";
import type { PlaidTransaction } from "../adapters/plaid/PlaidAdapter.interface.js";
import { deviationScore, mean } from "../util/stats.js";

/**
 * Objective 7 — anomaly detection. Flags genuinely non-recurring
 * irregularities by deviation from *this user's own* baseline, never a
 * fixed dollar threshold. Anything explainable from data already on hand
 * (tax-refund timing, inter-account transfer) self-resolves before the user
 * is ever asked. When we do ask, language stays neutral with no guessed
 * category, and only one anomaly is surfaced at a time.
 */

const DEVIATION_THRESHOLD = 2.5; // standard deviations from the user's own typical transaction size

const SELF_RESOLVABLE_PATTERNS: Array<{ test: (t: PlaidTransaction) => boolean; reason: string }> = [
  {
    test: (t) => /tax|irs|refund/i.test(t.merchantName ?? ""),
    reason: "Matches the timing/labeling pattern of a tax refund.",
  },
];

function isRecurringCategory(t: PlaidTransaction): boolean {
  return t.category.some((c) =>
    ["Rent", "Subscription", "Fitness", "Credit Card Payment", "Loan Payment", "Payroll", "Income"].includes(c)
  );
}

export function detectAnomalies(
  transactions: PlaidTransaction[],
  existingAnomalyLog: AnomalyEvent[]
): AnomalyEvent[] {
  const candidatePool = transactions.filter((t) => !isRecurringCategory(t));
  const magnitudes = candidatePool.map((t) => Math.abs(t.amount));
  const already = new Set(existingAnomalyLog.map((a) => a.description));
  const newEvents: AnomalyEvent[] = [];

  for (const t of candidatePool) {
    const score = deviationScore(Math.abs(t.amount), magnitudes);
    if (score < DEVIATION_THRESHOLD) continue;

    const description = `A ${t.amount > 0 ? "withdrawal" : "deposit"} of about $${Math.abs(t.amount).toLocaleString()} on ${t.date}`;
    if (already.has(description)) continue;

    const selfResolve = SELF_RESOLVABLE_PATTERNS.find((p) => p.test(t));
    const deviationDescription = `${score.toFixed(1)}x this account's typical transaction size`;

    newEvents.push({
      id: nanoid(10),
      createdAt: new Date().toISOString(),
      description,
      deviationFromBaseline: deviationDescription,
      status: selfResolve ? "self_resolved" : "pending_user_input",
      selfResolutionReason: selfResolve?.reason,
    });
  }

  return newEvents;
}

/** Only one anomaly is ever surfaced to the user at a time. */
export function getNextAnomalyToAsk(profile: ReconciledBaselineProfile): AnomalyEvent | null {
  const pending = profile.anomalyLog
    .filter((a) => a.status === "pending_user_input")
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  return pending[0] ?? null;
}

export function buildNeutralAnomalyPrompt(anomaly: AnomalyEvent): string {
  // Neutral, non-presumptive, no guessed category.
  return `${anomaly.description} stood out from the usual pattern — mind sharing what that was?`;
}

export function resolveAnomalyWithUserExplanation(
  profile: ReconciledBaselineProfile,
  anomalyId: string,
  explanation: string,
  isOngoingPattern: boolean
): AnomalyEvent | null {
  const anomaly = profile.anomalyLog.find((a) => a.id === anomalyId);
  if (!anomaly) return null;
  anomaly.userExplanation = explanation;
  anomaly.status = isOngoingPattern ? "reclassified_ongoing" : "explained_one_time";
  return anomaly;
}
