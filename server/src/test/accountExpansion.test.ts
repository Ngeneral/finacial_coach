import { describe, it, expect } from "vitest";
import { createEmptyProfile } from "../models/profileFactory.js";
import { field } from "../models/types.js";
import {
  detectAccountExpansionOpportunities,
  getNextExpansionPromptToShow,
  dismissExpansionPrompt,
  resolveExpansionPromptsForKind,
} from "../reconciliation/accountExpansion.js";
import type { RecurringObligation } from "../models/types.js";

function obligation(label: string, category: string): RecurringObligation {
  return {
    id: label.toLowerCase().replace(/\s+/g, "_"),
    label,
    amount: field(50, "confirmed", "high"),
    cadence: field("monthly", "confirmed", "high"),
    category,
  };
}

describe("Section 3 — contextual account-expansion", () => {
  it("prompts to link a credit card when a recurring card payment shows up in checking with none linked", () => {
    const profile = createEmptyProfile("u1");
    const prompts = detectAccountExpansionOpportunities(profile, [
      obligation("Chase Card Payment", "Credit Card Payment"),
    ]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0].suggestedKind).toBe("credit_card");
    expect(prompts[0].message).toMatch(/interest rate, terms, and statement date/);
  });

  it("never prompts for a kind that's already linked", () => {
    const profile = createEmptyProfile("u1");
    profile.linkedAccounts.push({
      id: "a1",
      plaidAccountId: "acc_credit",
      plaidItemId: "item1",
      institutionName: "Bank",
      kind: "credit_card",
      mask: "1234",
      linkedAt: new Date().toISOString(),
      linkTrigger: "onboarding",
    });
    const prompts = detectAccountExpansionOpportunities(profile, [
      obligation("Chase Card Payment", "Credit Card Payment"),
    ]);
    expect(prompts).toHaveLength(0);
  });

  it("never re-creates a prompt that already exists, even if dismissed", () => {
    const profile = createEmptyProfile("u1");
    const first = detectAccountExpansionOpportunities(profile, [
      obligation("Chase Card Payment", "Credit Card Payment"),
    ]);
    profile.accountExpansionPrompts.push(...first);
    dismissExpansionPrompt(profile, first[0].id);

    const second = detectAccountExpansionOpportunities(profile, [
      obligation("Chase Card Payment", "Credit Card Payment"),
    ]);
    expect(second).toHaveLength(0);
  });

  it("surfaces only one pending prompt at a time", () => {
    const profile = createEmptyProfile("u1");
    const prompts = detectAccountExpansionOpportunities(profile, [
      obligation("Chase Card Payment", "Credit Card Payment"),
      obligation("Sallie Mae Loan Payment", "Loan Payment"),
    ]);
    profile.accountExpansionPrompts.push(...prompts);
    const next = getNextExpansionPromptToShow(profile);
    expect(next).not.toBeNull();
    expect(profile.accountExpansionPrompts.filter((p) => p.status === "pending")).toHaveLength(2);
  });

  it("resolves a pending prompt once the matching account kind gets linked", () => {
    const profile = createEmptyProfile("u1");
    const prompts = detectAccountExpansionOpportunities(profile, [
      obligation("Chase Card Payment", "Credit Card Payment"),
    ]);
    profile.accountExpansionPrompts.push(...prompts);

    resolveExpansionPromptsForKind(profile, "credit_card");

    expect(profile.accountExpansionPrompts[0].status).toBe("linked");
    expect(getNextExpansionPromptToShow(profile)).toBeNull();
  });
});
