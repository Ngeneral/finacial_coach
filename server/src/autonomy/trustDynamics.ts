import { nanoid } from "nanoid";
import type { ActionBoundary, AutonomyLogEntry, AutonomyOutcome, AutonomyTier, ReconciledBaselineProfile } from "../models/types.js";
import { getCategoryState } from "./tiers.js";

/**
 * Section 6 trust dynamics: per-category progression, decay on inactivity,
 * and downgrade (not just pause) on decline/reversal.
 */

const TRUST_DECAY_DAYS = 60;

export function logAutonomyAction(
  profile: ReconciledBaselineProfile,
  params: {
    actionCategory: string;
    tier: AutonomyTier;
    trigger: string;
    reasoning: string;
    outcome: AutonomyOutcome;
    declineReason?: AutonomyLogEntry["declineReason"];
    declineReasonText?: string;
    noticeWindowSeconds?: number;
  }
): AutonomyLogEntry {
  const entry: AutonomyLogEntry = {
    id: nanoid(10),
    createdAt: new Date().toISOString(),
    ...params,
  };
  profile.autonomyHistory.push(entry);
  applyOutcome(profile, entry);
  return entry;
}

function applyOutcome(profile: ReconciledBaselineProfile, entry: AutonomyLogEntry): void {
  const state = getCategoryState(profile, entry.actionCategory);
  state.lastActivityAt = entry.createdAt;
  state.trustDecayedAt = undefined;

  switch (entry.outcome) {
    case "accepted":
      state.consecutiveAccepted += 1;
      break;
    case "declined":
      // A decline at Tier 1 has no lower tier to fall to — it just resets
      // the acceptance streak so escalation isn't offered prematurely.
      state.consecutiveAccepted = 0;
      break;
    case "opted_out":
    case "reversed":
      // Downgrade, not pause: drop a full tier and require a fresh run of
      // low-stakes confirmations before escalation is offered again.
      state.tier = Math.max(1, state.tier - 1) as AutonomyTier;
      state.consecutiveAccepted = 0;
      if (state.tier === 1) state.boundary = undefined;
      break;
  }
}

export function upgradeTier(
  profile: ReconciledBaselineProfile,
  actionCategory: string,
  newTier: AutonomyTier,
  boundary?: ActionBoundary
): void {
  const state = getCategoryState(profile, actionCategory);
  state.tier = newTier;
  state.consecutiveAccepted = 0; // fresh streak at the new tier
  if (boundary) state.boundary = boundary;
  state.lastActivityAt = new Date().toISOString();
}

/**
 * Long inactivity steps a category back to re-confirm rather than
 * continuing to act on stale trust. Call periodically (e.g. on session
 * start) rather than only in response to an event.
 */
export function decayInactiveTrust(profile: ReconciledBaselineProfile, now = new Date()): void {
  for (const state of profile.actionCategoryStates) {
    if (state.tier === 1) continue;
    const daysSinceActivity = (now.getTime() - new Date(state.lastActivityAt).getTime()) / 86_400_000;
    if (daysSinceActivity > TRUST_DECAY_DAYS) {
      state.tier = 1;
      state.consecutiveAccepted = 0;
      state.boundary = undefined;
      state.trustDecayedAt = now.toISOString();
    }
  }
}
