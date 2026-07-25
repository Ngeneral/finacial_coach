import { nanoid } from "nanoid";
import type { AutonomyLogEntry, ReconciledBaselineProfile } from "../models/types.js";
import type { ActionOffer } from "./actionOffers.js";

/**
 * Objective 10 — first permission/autonomy checkpoint. Records accept/
 * decline on the first offered action (from objective 2 and/or 6) as a
 * structured data point, compares it against the stated Q8 coaching-style
 * answer, and logs agreement or contradiction into the reconciliation log.
 * This is the seed data for the whole Section 6 trust ledger.
 */

export function recordFirstCheckpoint(
  profile: ReconciledBaselineProfile,
  offer: ActionOffer,
  outcome: "accepted" | "declined",
  declineReason?: "too_soon" | "prefer_control" | "did_not_understand" | "other",
  declineReasonText?: string
): AutonomyLogEntry {
  const entry: AutonomyLogEntry = {
    id: nanoid(10),
    createdAt: new Date().toISOString(),
    actionCategory: offer.actionCategory,
    tier: 1,
    trigger: offer.title,
    reasoning: offer.reasoning,
    outcome,
    declineReason,
    declineReasonText,
  };
  profile.autonomyHistory.push(entry);

  const coachingStyle = profile.identityAndGoals.coachingStyle.value;
  const expectedAccept = coachingStyle === "handle_it_for_me" || coachingStyle === "tell_me_what_to_do";
  const actuallyAccepted = outcome === "accepted";
  const agrees = expectedAccept === actuallyAccepted;

  profile.reconciliationLog.push({
    id: nanoid(10),
    createdAt: new Date().toISOString(),
    relatedOnboardingQuestionId: "q8_coaching_style",
    statedAnswer: coachingStyle,
    observedPattern: `First action offer ("${offer.title}") was ${outcome}.`,
    verdict: agrees ? "confirmed" : "contradicted",
    confidence: "medium",
    costingMoneyEachCycle: false,
  });

  return entry;
}
