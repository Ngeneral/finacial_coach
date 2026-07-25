import type { ActionCategoryState, AutonomyTier, ReconciledBaselineProfile } from "../models/types.js";

/**
 * Section 6 — tier architecture. Tiers are defined by an action's risk /
 * reversibility / scope characteristics, never by "bank transfer"
 * specifically. Each category here names a *rail* (see executionRail.ts)
 * but the tier logic below only ever reasons about the category's risk
 * metadata — a future brokerage or crypto category registers here with its
 * own railId and drops straight into the same tier machinery.
 */

export interface ActionCategoryDefinition {
  actionCategory: string;
  rail: string;
  reversible: boolean;
  /** Categories that are permanently confirm-first regardless of tier — debt
   * restructuring, large one-time transfers, irreversible decisions. */
  alwaysConfirmFirst: boolean;
  urgency: "time_sensitive" | "discretionary";
  description: string;
}

export const ACTION_CATEGORY_REGISTRY: Record<string, ActionCategoryDefinition> = {
  duplicate_charge_watch: {
    actionCategory: "duplicate_charge_watch",
    rail: "observation_only",
    reversible: true,
    alwaysConfirmFirst: false,
    urgency: "discretionary",
    description: "Flags duplicate/surprise charges. Pure observation, moves no money.",
  },
  minimum_payment_autopay: {
    actionCategory: "minimum_payment_autopay",
    rail: "unit_bank_transfer",
    reversible: true,
    alwaysConfirmFirst: false,
    urgency: "time_sensitive",
    description: "Covers just the minimum payment on a debt a few days before it's due.",
  },
  discretionary_sweep: {
    actionCategory: "discretionary_sweep",
    rail: "unit_bank_transfer",
    reversible: true,
    alwaysConfirmFirst: false,
    urgency: "discretionary",
    description: "Sweeps a bounded amount into a named savings goal on a standing schedule.",
  },
  debt_restructuring: {
    actionCategory: "debt_restructuring",
    rail: "unit_bank_transfer",
    reversible: false,
    alwaysConfirmFirst: true,
    urgency: "discretionary",
    description: "Refinancing, consolidating, or otherwise restructuring a debt.",
  },
  large_one_time_transfer: {
    actionCategory: "large_one_time_transfer",
    rail: "unit_bank_transfer",
    reversible: false,
    alwaysConfirmFirst: true,
    urgency: "time_sensitive",
    description: "A one-off transfer above the user's own large-transfer threshold.",
  },
};

const TIER1_TO_TIER2_MIN_ACCEPTS = 3;
const TIER2_TO_TIER3_MIN_CATEGORIES_AT_TIER2 = 2;

export function getCategoryDefinition(actionCategory: string): ActionCategoryDefinition {
  const def = ACTION_CATEGORY_REGISTRY[actionCategory];
  if (!def) throw new Error(`Unknown action category: ${actionCategory}`);
  return def;
}

export function getCategoryState(
  profile: ReconciledBaselineProfile,
  actionCategory: string
): ActionCategoryState {
  let state = profile.actionCategoryStates.find((s) => s.actionCategory === actionCategory);
  if (!state) {
    state = {
      actionCategory,
      tier: 1,
      consecutiveAccepted: 0,
      lastActivityAt: new Date().toISOString(),
    };
    profile.actionCategoryStates.push(state);
  }
  return state;
}

/**
 * Trust progression is strictly per action-category — comfort in one
 * category never auto-unlocks another. Tier 3 additionally requires
 * sustained comfort *across* multiple categories (breadth of delegation),
 * not just depth in one.
 */
export function isEligibleForTierUpgrade(profile: ReconciledBaselineProfile, actionCategory: string): AutonomyTier | null {
  const state = getCategoryState(profile, actionCategory);
  const def = getCategoryDefinition(actionCategory);
  if (def.alwaysConfirmFirst) return null; // these never escalate past confirm-first

  if (state.tier === 1 && state.consecutiveAccepted >= TIER1_TO_TIER2_MIN_ACCEPTS) {
    return 2;
  }

  if (state.tier === 2) {
    const categoriesAtTier2OrAbove = profile.actionCategoryStates.filter(
      (s) => s.tier >= 2 && s.actionCategory !== actionCategory
    ).length;
    if (
      state.consecutiveAccepted >= TIER1_TO_TIER2_MIN_ACCEPTS &&
      categoriesAtTier2OrAbove >= TIER2_TO_TIER3_MIN_CATEGORIES_AT_TIER2 - 1
    ) {
      return 3;
    }
  }

  return null;
}
