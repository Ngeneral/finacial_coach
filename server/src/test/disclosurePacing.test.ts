import { describe, it, expect } from "vitest";
import { createEmptyProfile } from "../models/profileFactory.js";
import { getNextFindingToDeliver, markFindingDelivered, recordFindingResponse } from "../reconciliation/disclosurePacing.js";
import type { ReconciliationFinding } from "../models/types.js";

function makeFinding(partial: Partial<ReconciliationFinding>): ReconciliationFinding {
  return {
    id: partial.id ?? Math.random().toString(36).slice(2),
    createdAt: new Date().toISOString(),
    observedPattern: "pattern",
    verdict: "unverified",
    confidence: "medium",
    costingMoneyEachCycle: false,
    ...partial,
  };
}

describe("Section 4, objective 4 — disclosure pacing", () => {
  it("delivers confirmations before contradictions", () => {
    const profile = createEmptyProfile("u1");
    profile.reconciliationLog = [
      makeFinding({ id: "contradiction", verdict: "contradicted" }),
      makeFinding({ id: "confirmation", verdict: "confirmed" }),
    ];
    const next = getNextFindingToDeliver(profile);
    expect(next?.id).toBe("confirmation");
  });

  it("lets a finding that's actively costing the user money jump the queue", () => {
    const profile = createEmptyProfile("u1");
    profile.reconciliationLog = [
      makeFinding({ id: "confirmation", verdict: "confirmed" }),
      makeFinding({ id: "costing", verdict: "unverified", costingMoneyEachCycle: true }),
    ];
    const next = getNextFindingToDeliver(profile);
    expect(next?.id).toBe("costing");
  });

  it("holds off on surfacing a new finding while the last one awaits a response", () => {
    const profile = createEmptyProfile("u1");
    profile.reconciliationLog = [makeFinding({ id: "a", verdict: "confirmed" }), makeFinding({ id: "b", verdict: "confirmed" })];
    markFindingDelivered(profile, "a");
    expect(getNextFindingToDeliver(profile)).toBeNull();
  });

  it("frames contradictions as open questions, never corrections", () => {
    const profile = createEmptyProfile("u1");
    profile.reconciliationLog = [makeFinding({ id: "a", verdict: "contradicted" })];
    const delivered = markFindingDelivered(profile, "a");
    expect(delivered?.deliveredAs).toBe("open_question");
  });

  it("resumes pacing once the user responds", () => {
    const profile = createEmptyProfile("u1");
    profile.reconciliationLog = [makeFinding({ id: "a", verdict: "confirmed" }), makeFinding({ id: "b", verdict: "confirmed" })];
    markFindingDelivered(profile, "a");
    recordFindingResponse(profile, "a", "confirmed");
    expect(getNextFindingToDeliver(profile)?.id).toBe("b");
  });
});
