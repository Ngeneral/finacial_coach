import { describe, it, expect } from "vitest";
import { createEmptyProfile } from "../models/profileFactory.js";
import { field } from "../models/types.js";
import { validateAgainstBoundary } from "../autonomy/boundaries.js";

describe("Section 6 — boundary design", () => {
  it("the hard dollar ceiling always wins even when percentage math would allow more", () => {
    const profile = createEmptyProfile("u1");
    profile.cashFlow.discretionaryMonthlyTotal = field(10_000, "confirmed", "high");

    // 10% of $10,000 discretionary = $1,000, well above the $200 hard ceiling.
    const result = validateAgainstBoundary(
      profile,
      { percentageOf: "discretionary_flow", percentageLimit: 0.1, hardDollarCeiling: 200 },
      50_000 // $500.00
    );

    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/hard ceiling/);
  });

  it("rejects amounts over the personalized percentage limit even under the hard ceiling", () => {
    const profile = createEmptyProfile("u1");
    profile.cashFlow.discretionaryMonthlyTotal = field(500, "confirmed", "high");

    const result = validateAgainstBoundary(
      profile,
      { percentageOf: "discretionary_flow", percentageLimit: 0.1, hardDollarCeiling: 2000 },
      10_000 // $100.00, which is 20% of $500
    );

    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/exceeds 10%/);
  });

  it("allows amounts within both the percentage limit and the hard ceiling", () => {
    const profile = createEmptyProfile("u1");
    profile.cashFlow.discretionaryMonthlyTotal = field(500, "confirmed", "high");

    const result = validateAgainstBoundary(
      profile,
      { percentageOf: "discretionary_flow", percentageLimit: 0.1, hardDollarCeiling: 2000 },
      4_000 // $40.00, 8% of $500
    );

    expect(result.allowed).toBe(true);
  });
});
