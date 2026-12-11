import type { ReconciledBaselineProfile } from "../models/types.js";
import { getCreditBureauAdapter } from "./index.js";

/**
 * Section 3 — credit bureau access is a separate, later consent step,
 * triggered only once the reconciled profile shows debt is an active
 * concern for this user. Never part of onboarding. Every eligibility
 * reason is tied to something the profile actually shows — consistent
 * with the "transparency by default" operating principle — and once
 * offered, this never auto-re-offers (it's a one-time ask, not a nag).
 */

const HIGH_APR_THRESHOLD = 15;

export interface CreditBureauEligibility {
  eligible: boolean;
  reason?: string;
}

export function evaluateCreditBureauConsentEligibility(profile: ReconciledBaselineProfile): CreditBureauEligibility {
  if (profile.debtInventory.length === 0) {
    return { eligible: false };
  }

  const statedDebtConcern =
    profile.identityAndGoals.primaryGoal.value === "pay_down_debt" ||
    profile.identityAndGoals.stressTrigger.value === "debt_weight";

  const costlyDebt = profile.debtInventory.find(
    (d) => d.apr.value >= HIGH_APR_THRESHOLD && d.currentPayment.value <= d.minimumPayment.value * 1.1
  );

  const unexpectedExpenseContradiction = profile.reconciliationLog.some(
    (f) => f.relatedOnboardingQuestionId === "q5_unexpected_reaction" && f.verdict === "contradicted"
  );

  if (costlyDebt) {
    return {
      eligible: true,
      reason: `${costlyDebt.label} is carrying a ${costlyDebt.apr.value}% APR near the minimum payment — a fuller credit picture would help here.`,
    };
  }
  if (statedDebtConcern) {
    return {
      eligible: true,
      reason: "You've told us debt is a real concern right now, and there's debt showing up to act on that.",
    };
  }
  if (unexpectedExpenseContradiction) {
    return {
      eligible: true,
      reason: "Debt is showing up as more of a day-to-day factor than you first expected.",
    };
  }
  return { eligible: false };
}

/**
 * Called at the end of every reconciliation pass. This only ever flips
 * `not_eligible` -> `eligible` (or confirms it stays `not_eligible`) — it
 * never touches `offered`/`granted`/`declined`, so re-running reconciliation
 * can't re-surface or reset a consent decision the user already made.
 */
export function maybeOfferCreditBureauConsent(profile: ReconciledBaselineProfile): void {
  if (profile.creditBureauConsent.status !== "not_eligible" && profile.creditBureauConsent.status !== "eligible") {
    return;
  }

  const { eligible, reason } = evaluateCreditBureauConsentEligibility(profile);
  if (!eligible) {
    profile.creditBureauConsent.status = "not_eligible";
    return;
  }

  profile.creditBureauConsent.status = "eligible";
  profile.creditBureauConsent.eligibilityReason = reason;
}

export function buildCreditBureauDisclosure(scope: string): string {
  return (
    "This would be a soft credit check — it does NOT affect your credit score, and it's separate from applying for anything. " +
    "It lets me see your full tradeline history (not just what's linked here) so I can give you a complete debt picture. " +
    `It doesn't let me open, close, or change anything, and you can revoke it at any time. Scope: ${scope}.`
  );
}

export interface CreditBureauOffer {
  message: string;
}

/** Actually surfaces the offer (flips `eligible` -> `offered`). Kept as a
 * separate step from eligibility so the chat/dashboard layer decides the
 * moment to show it, rather than the pipeline firing it the instant it's
 * true — same "one thing at a time" pacing used for reconciliation findings. */
export function offerCreditBureauConsent(profile: ReconciledBaselineProfile): CreditBureauOffer | null {
  if (profile.creditBureauConsent.status !== "eligible") return null;

  profile.creditBureauConsent.status = "offered";
  profile.creditBureauConsent.offeredAt = new Date().toISOString();
  profile.creditBureauConsent.scope = "full tradeline history and a soft-pull score range, no account-opening authority";

  return {
    message: `${profile.creditBureauConsent.eligibilityReason} Want me to pull a soft credit check so I can see your full debt picture, not just what's linked here? ${buildCreditBureauDisclosure(profile.creditBureauConsent.scope)}`,
  };
}

export async function recordCreditBureauConsentResponse(
  profile: ReconciledBaselineProfile,
  granted: boolean
): Promise<void> {
  if (granted) {
    profile.creditBureauConsent.status = "granted";
    profile.creditBureauConsent.grantedAt = new Date().toISOString();
    const adapter = getCreditBureauAdapter();
    const pull = await adapter.softPull(profile.userId, profile.debtInventory.length);
    profile.creditBureauConsent.report = { pulledAt: new Date().toISOString(), ...pull };
  } else {
    profile.creditBureauConsent.status = "declined";
    profile.creditBureauConsent.declinedAt = new Date().toISOString();
  }
}
