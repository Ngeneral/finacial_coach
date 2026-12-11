import { nanoid } from "nanoid";
import type { AccountExpansionPrompt, RecurringObligation, ReconciledBaselineProfile } from "../models/types.js";

/**
 * Section 3 — contextual account-expansion. Credit cards and loans get
 * linked via contextually-triggered asks (a recurring payment to one
 * observed in checking), never a blanket "link everything" screen. The
 * canonical example from the spec: a recurring credit-card payment shows
 * up in checking with no credit card account linked yet.
 */

const KIND_BY_CATEGORY: Record<string, "credit_card" | "loan"> = {
  "Credit Card Payment": "credit_card",
  "Loan Payment": "loan",
};

const CONTEXTUAL_DISCLOSURE_ECHO: Record<"credit_card" | "loan", string> = {
  credit_card:
    "Once I can see the interest rate, terms, and statement date, I can help decide when and how much to pay.",
  loan:
    "Once I can see the rate, term, and payoff schedule, I can help you see exactly where this stands and what paying extra would actually do.",
};

export function buildContextualPrompt(obligationLabel: string, kind: "credit_card" | "loan"): string {
  const noun = kind === "credit_card" ? "credit card" : "loan";
  return `I'm seeing a recurring payment to a ${noun} ("${obligationLabel}") — want to link that too? ${CONTEXTUAL_DISCLOSURE_ECHO[kind]}`;
}

/**
 * Scans the fixed-obligation baseline (objective 1) for recurring payments
 * that look like they're going to an account kind the user hasn't linked
 * yet, and creates one prompt per obligation the first time it's seen. A
 * prompt is never re-created once it exists (pending, linked, or dismissed)
 * — this never nags.
 */
export function detectAccountExpansionOpportunities(
  profile: ReconciledBaselineProfile,
  fixedObligations: RecurringObligation[]
): AccountExpansionPrompt[] {
  const created: AccountExpansionPrompt[] = [];

  for (const obligation of fixedObligations) {
    const suggestedKind = KIND_BY_CATEGORY[obligation.category];
    if (!suggestedKind) continue;

    const alreadyLinked = profile.linkedAccounts.some((a) => a.kind === suggestedKind);
    if (alreadyLinked) continue;

    const existingPrompt = profile.accountExpansionPrompts.some(
      (p) => p.triggerObligationLabel === obligation.label
    );
    if (existingPrompt) continue;

    created.push({
      id: nanoid(10),
      createdAt: new Date().toISOString(),
      suggestedKind,
      triggerObligationLabel: obligation.label,
      message: buildContextualPrompt(obligation.label, suggestedKind),
      status: "pending",
    });
  }

  return created;
}

/** Only one expansion prompt is ever surfaced at a time — same pacing
 * philosophy as reconciliation findings (Section 4, objective 4). */
export function getNextExpansionPromptToShow(profile: ReconciledBaselineProfile): AccountExpansionPrompt | null {
  const pending = profile.accountExpansionPrompts
    .filter((p) => p.status === "pending")
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  return pending[0] ?? null;
}

export function markExpansionPromptDelivered(
  profile: ReconciledBaselineProfile,
  promptId: string
): AccountExpansionPrompt | null {
  const prompt = profile.accountExpansionPrompts.find((p) => p.id === promptId);
  if (!prompt) return null;
  prompt.deliveredAt = new Date().toISOString();
  return prompt;
}

export function dismissExpansionPrompt(
  profile: ReconciledBaselineProfile,
  promptId: string
): AccountExpansionPrompt | null {
  const prompt = profile.accountExpansionPrompts.find((p) => p.id === promptId);
  if (!prompt) return null;
  prompt.status = "dismissed";
  prompt.resolvedAt = new Date().toISOString();
  return prompt;
}

/** Called once a new account of the given kind actually gets linked, so any
 * still-pending prompt that asked for exactly this doesn't linger. */
export function resolveExpansionPromptsForKind(
  profile: ReconciledBaselineProfile,
  kind: "credit_card" | "loan"
): void {
  for (const p of profile.accountExpansionPrompts) {
    if (p.suggestedKind === kind && p.status === "pending") {
      p.status = "linked";
      p.resolvedAt = new Date().toISOString();
    }
  }
}
