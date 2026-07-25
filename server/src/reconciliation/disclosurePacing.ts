import type { ReconciliationFinding, ReconciledBaselineProfile } from "../models/types.js";

/**
 * Objective 4 — disclosure pacing. Delivers one finding per interaction:
 * confirmations first (trust-building), contradictions/hard truths spaced
 * across sessions (never stacked), except a finding that's actively costing
 * the user money each cycle, which jumps the queue — but is still delivered
 * as a gentle open question, never a correction. Pacing after the first
 * finding follows the user's engagement signal, not a fixed schedule: if the
 * last delivered finding hasn't been responded to yet, we hold off rather
 * than stacking another one on top.
 */

const ENGAGEMENT_COOLDOWN_HOURS = 12;

export function getNextFindingToDeliver(profile: ReconciledBaselineProfile): ReconciliationFinding | null {
  const undelivered = profile.reconciliationLog.filter((f) => !f.deliveredAt);
  if (undelivered.length === 0) return null;

  const mostRecentDelivered = [...profile.reconciliationLog]
    .filter((f) => f.deliveredAt)
    .sort((a, b) => (a.deliveredAt! < b.deliveredAt! ? 1 : -1))[0];

  if (mostRecentDelivered && !mostRecentDelivered.userResponse) {
    const hoursSince = (Date.now() - new Date(mostRecentDelivered.deliveredAt!).getTime()) / 3_600_000;
    if (hoursSince < ENGAGEMENT_COOLDOWN_HOURS) {
      return null; // give the user room to respond before surfacing more
    }
  }

  const costingMoney = undelivered
    .filter((f) => f.costingMoneyEachCycle)
    .sort((a, b) => (a.confidence > b.confidence ? -1 : 1));
  if (costingMoney.length > 0) return costingMoney[0];

  const confirmations = undelivered.filter((f) => f.verdict === "confirmed");
  if (confirmations.length > 0) return confirmations[0];

  const unverified = undelivered.filter((f) => f.verdict === "unverified");
  if (unverified.length > 0) return unverified[0];

  const contradictions = undelivered.filter((f) => f.verdict === "contradicted");
  return contradictions[0] ?? null;
}

export function markFindingDelivered(
  profile: ReconciledBaselineProfile,
  findingId: string
): ReconciliationFinding | null {
  const finding = profile.reconciliationLog.find((f) => f.id === findingId);
  if (!finding) return null;
  finding.deliveredAt = new Date().toISOString();
  // Contradictions are always framed as open questions, never corrections.
  finding.deliveredAs = finding.verdict === "confirmed" ? "confirmation" : "open_question";
  return finding;
}

export function recordFindingResponse(
  profile: ReconciledBaselineProfile,
  findingId: string,
  response: "confirmed" | "corrected" | "no_response"
): ReconciliationFinding | null {
  const finding = profile.reconciliationLog.find((f) => f.id === findingId);
  if (!finding) return null;
  finding.userResponse = response;
  finding.userResponseAt = new Date().toISOString();
  return finding;
}
