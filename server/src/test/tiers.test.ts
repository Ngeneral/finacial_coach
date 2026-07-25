import { describe, it, expect } from "vitest";
import { createEmptyProfile } from "../models/profileFactory.js";
import { getCategoryState, isEligibleForTierUpgrade, ACTION_CATEGORY_REGISTRY } from "../autonomy/tiers.js";
import { logAutonomyAction, upgradeTier, decayInactiveTrust } from "../autonomy/trustDynamics.js";

describe("Section 6 — tier architecture", () => {
  it("tracks trust strictly per action-category (no cross-category unlock)", () => {
    const profile = createEmptyProfile("u1");
    for (let i = 0; i < 3; i++) {
      logAutonomyAction(profile, {
        actionCategory: "minimum_payment_autopay",
        tier: 1,
        trigger: "t",
        reasoning: "r",
        outcome: "accepted",
      });
    }
    expect(isEligibleForTierUpgrade(profile, "minimum_payment_autopay")).toBe(2);
    // A totally different category has seen zero activity — must not inherit eligibility.
    expect(isEligibleForTierUpgrade(profile, "discretionary_sweep")).toBeNull();
    expect(getCategoryState(profile, "discretionary_sweep").tier).toBe(1);
  });

  it("never offers tier upgrades for always-confirm-first categories", () => {
    const profile = createEmptyProfile("u1");
    for (let i = 0; i < 10; i++) {
      logAutonomyAction(profile, {
        actionCategory: "debt_restructuring",
        tier: 1,
        trigger: "t",
        reasoning: "r",
        outcome: "accepted",
      });
    }
    expect(ACTION_CATEGORY_REGISTRY.debt_restructuring.alwaysConfirmFirst).toBe(true);
    expect(isEligibleForTierUpgrade(profile, "debt_restructuring")).toBeNull();
  });

  it("downgrades a full tier (not just pauses) on opt-out, and resets the streak", () => {
    const profile = createEmptyProfile("u1");
    upgradeTier(profile, "discretionary_sweep", 2, {
      percentageOf: "discretionary_flow",
      percentageLimit: 0.1,
      hardDollarCeiling: 200,
    });
    logAutonomyAction(profile, {
      actionCategory: "discretionary_sweep",
      tier: 2,
      trigger: "weekly sweep",
      reasoning: "r",
      outcome: "opted_out",
    });
    const state = getCategoryState(profile, "discretionary_sweep");
    expect(state.tier).toBe(1);
    expect(state.consecutiveAccepted).toBe(0);
    expect(state.boundary).toBeUndefined();
  });

  it("decays stale trust back to Tier 1 after long inactivity", () => {
    const profile = createEmptyProfile("u1");
    upgradeTier(profile, "discretionary_sweep", 3, {
      percentageOf: "income",
      percentageLimit: 0.05,
      hardDollarCeiling: 500,
    });
    const state = getCategoryState(profile, "discretionary_sweep");
    state.lastActivityAt = new Date(Date.now() - 90 * 86_400_000).toISOString();

    decayInactiveTrust(profile);

    expect(getCategoryState(profile, "discretionary_sweep").tier).toBe(1);
    expect(getCategoryState(profile, "discretionary_sweep").trustDecayedAt).toBeDefined();
  });
});
