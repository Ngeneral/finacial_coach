import { describe, it, expect } from "vitest";
import { createEmptyProfile } from "../models/profileFactory.js";
import { field } from "../models/types.js";
import { resolveDebtVsAlternativeUse, ProfileNotReconciledError } from "../strategyEngine/strategyResolutionEngine.js";

describe("Section 7 — Strategy-Resolution Engine", () => {
  it("refuses to run on a partial/freshly-onboarded profile", () => {
    const profile = createEmptyProfile("u1");
    profile.reconciliationComplete = false;
    expect(() =>
      resolveDebtVsAlternativeUse(profile, { debtId: "x", monthlyAmountAvailable: 100, assumedAlternativeReturnPercent: 7 })
    ).toThrow(ProfileNotReconciledError);
  });

  it("weighs three layers and leans toward paydown for high-APR debt tied to a stated stress trigger", () => {
    const profile = createEmptyProfile("u1");
    profile.reconciliationComplete = true;
    profile.identityAndGoals.stressTrigger = field("debt_weight", "stated", "medium");
    profile.debtInventory = [
      {
        id: "cc1",
        label: "Test Card",
        balance: field(1000, "confirmed", "high"),
        apr: field(25, "confirmed", "high"),
        minimumPayment: field(30, "confirmed", "high"),
        currentPayment: field(30, "inferred", "medium"),
        monthlyRealCost: field(20.8, "inferred", "high"),
      },
    ];

    const resolution = resolveDebtVsAlternativeUse(profile, {
      debtId: "cc1",
      monthlyAmountAvailable: 150,
      assumedAlternativeReturnPercent: 7,
    });

    expect(resolution.layers).toHaveLength(3);
    expect(resolution.layers.map((l) => l.layer)).toEqual([
      "arbitrage_math",
      "second_order_optionality",
      "behavioral_psychological",
    ]);
    expect(resolution.overallLean).toBe("debt_paydown");
    expect(resolution.disclaimer).toMatch(/not an instruction/);
  });
});
