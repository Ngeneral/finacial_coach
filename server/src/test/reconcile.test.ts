import { describe, it, expect } from "vitest";
import { createEmptyProfile } from "../models/profileFactory.js";
import { reconcileStatedVsBehavior } from "../reconciliation/reconcile.js";
import type { SpendingMapResult } from "../reconciliation/spendingMap.js";
import { field } from "../models/types.js";

describe("Section 4, objective 3 — reconciliation tolerance bands", () => {
  it("never forces Q7/Q8 into confirmed/contradicted — always unverified for lack of a reliable signal", () => {
    const profile = createEmptyProfile("u1");
    profile.onboardingAnswers = [
      { questionId: "q7_confidence", value: "very_confident", answeredAt: new Date().toISOString() },
      { questionId: "q8_coaching_style", value: "handle_it_for_me", answeredAt: new Date().toISOString() },
    ];
    const emptyMap: SpendingMapResult = { tags: [], irregularCategories: [] };

    const findings = reconcileStatedVsBehavior(profile, emptyMap, []);
    const q7 = findings.find((f) => f.relatedOnboardingQuestionId === "q7_confidence");
    const q8 = findings.find((f) => f.relatedOnboardingQuestionId === "q8_coaching_style");

    expect(q7?.verdict).toBe("unverified");
    expect(q8?.verdict).toBe("unverified");
  });

  it("flags a debt paid near minimum at high APR as actively costing money each cycle", () => {
    const profile = createEmptyProfile("u1");
    const emptyMap: SpendingMapResult = { tags: [], irregularCategories: [] };

    const findings = reconcileStatedVsBehavior(profile, emptyMap, [
      {
        id: "d1",
        label: "High APR Card",
        balance: field(2000, "confirmed", "high"),
        apr: field(27, "confirmed", "high"),
        minimumPayment: field(40, "confirmed", "high"),
        currentPayment: field(41, "inferred", "medium"),
        monthlyRealCost: field(45, "inferred", "high"),
      },
    ]);

    const costing = findings.find((f) => f.costingMoneyEachCycle);
    expect(costing).toBeDefined();
    expect(costing?.verdict).toBe("unverified");
  });
});
