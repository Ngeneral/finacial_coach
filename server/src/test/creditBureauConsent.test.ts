import { describe, it, expect } from "vitest";
import { createEmptyProfile } from "../models/profileFactory.js";
import { field } from "../models/types.js";
import {
  evaluateCreditBureauConsentEligibility,
  maybeOfferCreditBureauConsent,
  offerCreditBureauConsent,
  recordCreditBureauConsentResponse,
} from "../creditBureau/creditBureauConsent.js";

describe("Section 3 — credit bureau consent", () => {
  it("is never eligible with no debt on file", () => {
    const profile = createEmptyProfile("u1");
    expect(evaluateCreditBureauConsentEligibility(profile).eligible).toBe(false);
  });

  it("is never offered as part of onboarding — only after a reconciliation pass finds debt is an active concern", () => {
    const profile = createEmptyProfile("u1");
    profile.debtInventory = [
      {
        id: "d1",
        label: "Card",
        balance: field(500, "confirmed", "high"),
        apr: field(5, "confirmed", "high"),
        minimumPayment: field(25, "confirmed", "high"),
        currentPayment: field(100, "inferred", "medium"),
        monthlyRealCost: field(2, "inferred", "high"),
      },
    ];
    // Low APR, paid well above minimum, no stated concern — debt exists but isn't an "active concern".
    expect(evaluateCreditBureauConsentEligibility(profile).eligible).toBe(false);
  });

  it("becomes eligible when a debt is high-APR and paid near the minimum", () => {
    const profile = createEmptyProfile("u1");
    profile.debtInventory = [
      {
        id: "d1",
        label: "High APR Card",
        balance: field(2000, "confirmed", "high"),
        apr: field(27, "confirmed", "high"),
        minimumPayment: field(40, "confirmed", "high"),
        currentPayment: field(41, "inferred", "medium"),
        monthlyRealCost: field(45, "inferred", "high"),
      },
    ];
    const { eligible, reason } = evaluateCreditBureauConsentEligibility(profile);
    expect(eligible).toBe(true);
    expect(reason).toMatch(/27%/);
  });

  it("becomes eligible when debt is the user's stated stress trigger", () => {
    const profile = createEmptyProfile("u1");
    profile.identityAndGoals.stressTrigger = field("debt_weight", "stated", "medium");
    profile.debtInventory = [
      {
        id: "d1",
        label: "Loan",
        balance: field(1000, "confirmed", "high"),
        apr: field(5, "confirmed", "high"),
        minimumPayment: field(50, "confirmed", "high"),
        currentPayment: field(200, "inferred", "medium"),
        monthlyRealCost: field(4, "inferred", "high"),
      },
    ];
    expect(evaluateCreditBureauConsentEligibility(profile).eligible).toBe(true);
  });

  it("flips not_eligible -> eligible via the pipeline hook, but never auto-surfaces the offer", () => {
    const profile = createEmptyProfile("u1");
    profile.identityAndGoals.primaryGoal = field("pay_down_debt", "stated", "medium");
    profile.debtInventory = [
      {
        id: "d1",
        label: "Loan",
        balance: field(1000, "confirmed", "high"),
        apr: field(5, "confirmed", "high"),
        minimumPayment: field(50, "confirmed", "high"),
        currentPayment: field(200, "inferred", "medium"),
        monthlyRealCost: field(4, "inferred", "high"),
      },
    ];
    maybeOfferCreditBureauConsent(profile);
    expect(profile.creditBureauConsent.status).toBe("eligible");
  });

  it("never re-surfaces or resets a decision the user already made", async () => {
    const profile = createEmptyProfile("u1");
    profile.identityAndGoals.primaryGoal = field("pay_down_debt", "stated", "medium");
    profile.debtInventory = [
      {
        id: "d1",
        label: "Loan",
        balance: field(1000, "confirmed", "high"),
        apr: field(5, "confirmed", "high"),
        minimumPayment: field(50, "confirmed", "high"),
        currentPayment: field(200, "inferred", "medium"),
        monthlyRealCost: field(4, "inferred", "high"),
      },
    ];
    maybeOfferCreditBureauConsent(profile);
    const offer = offerCreditBureauConsent(profile);
    expect(offer).not.toBeNull();
    await recordCreditBureauConsentResponse(profile, false);
    expect(profile.creditBureauConsent.status).toBe("declined");

    // Re-running the pipeline hook after a decline must not reset anything.
    maybeOfferCreditBureauConsent(profile);
    expect(profile.creditBureauConsent.status).toBe("declined");
  });

  it("records an illustrative soft-pull report on grant, never a precise invented score", async () => {
    const profile = createEmptyProfile("u1");
    profile.identityAndGoals.primaryGoal = field("pay_down_debt", "stated", "medium");
    profile.debtInventory = [
      {
        id: "d1",
        label: "Loan",
        balance: field(1000, "confirmed", "high"),
        apr: field(5, "confirmed", "high"),
        minimumPayment: field(50, "confirmed", "high"),
        currentPayment: field(200, "inferred", "medium"),
        monthlyRealCost: field(4, "inferred", "high"),
      },
    ];
    maybeOfferCreditBureauConsent(profile);
    offerCreditBureauConsent(profile);
    await recordCreditBureauConsentResponse(profile, true);

    expect(profile.creditBureauConsent.status).toBe("granted");
    expect(profile.creditBureauConsent.report?.scoreRangeLabel).toMatch(/-/);
  });
});
