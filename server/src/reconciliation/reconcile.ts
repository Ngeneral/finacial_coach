import { nanoid } from "nanoid";
import type { DebtLineItem, ReconciliationFinding, ReconciledBaselineProfile } from "../models/types.js";
import type { SpendingMapResult } from "./spendingMap.js";

/**
 * Objective 3 — reconciles each checkable Part 1 answer against real
 * behavior using tolerance bands rather than exact-match binary tests, and
 * separately performs a reverse scan for data patterns with no matching
 * Part 1 answer at all. Anything without a reliable data signal is left
 * explicitly `unverified` — it is never forced into confirmed/contradicted.
 */

function findAnswer(profile: ReconciledBaselineProfile, questionId: string) {
  return profile.onboardingAnswers.find((a) => a.questionId === questionId);
}

export function reconcileStatedVsBehavior(
  profile: ReconciledBaselineProfile,
  spendingMap: SpendingMapResult,
  debtInventory: DebtLineItem[]
): ReconciliationFinding[] {
  const findings: ReconciliationFinding[] = [];

  findings.push(...reconcileProtectedSpending(profile, spendingMap));
  findings.push(...reconcileUnexpectedExpenseReaction(profile, debtInventory));
  findings.push(...alwaysUnverified(profile));
  findings.push(...reverseScanUnflaggedFindings(profile, spendingMap, debtInventory));

  return findings;
}

/** Q4: stated protected categories vs. what the spending trend actually shows. */
function reconcileProtectedSpending(
  profile: ReconciledBaselineProfile,
  spendingMap: SpendingMapResult
): ReconciliationFinding[] {
  const answer = findAnswer(profile, "q4_protected_spending");
  if (!answer) return [];
  const statedLabels = Array.isArray(answer.value) ? answer.value : [answer.value];
  const findings: ReconciliationFinding[] = [];

  for (const label of statedLabels) {
    const match = spendingMap.tags.find(
      (t) => t.category.toLowerCase().includes(label.toLowerCase()) || label.toLowerCase().includes(t.category.toLowerCase())
    );

    if (!match) {
      findings.push(
        makeFinding({
          questionId: "q4_protected_spending",
          statedAnswer: label,
          observedPattern: `No clear recurring spending pattern found that matches "${label}" yet.`,
          verdict: "unverified",
          confidence: "low",
        })
      );
      continue;
    }

    // Tolerance band: a stable-or-mild trend counts as confirming the
    // "protected" claim; only a real drift signature counts as tension.
    if (match.trendSignature === "steepening" && match.tag.value !== "protected") {
      findings.push(
        makeFinding({
          questionId: "q4_protected_spending",
          statedAnswer: label,
          observedPattern: `Spending in "${match.category}" has been trending upward over the past several months.`,
          verdict: "contradicted",
          confidence: match.tag.confidence,
        })
      );
    } else {
      findings.push(
        makeFinding({
          questionId: "q4_protected_spending",
          statedAnswer: label,
          observedPattern: `"${match.category}" shows up as a steady, consistent pattern — consistent with something you'd protect.`,
          verdict: "confirmed",
          confidence: match.tag.confidence,
        })
      );
    }
  }

  return findings;
}

/** Q5: gut reaction to unexpected expenses vs. whether debt is actually absorbing shocks. */
function reconcileUnexpectedExpenseReaction(
  profile: ReconciledBaselineProfile,
  debtInventory: DebtLineItem[]
): ReconciliationFinding[] {
  const answer = findAnswer(profile, "q5_unexpected_reaction");
  if (!answer) return [];
  const stated = answer.otherText ?? (answer.value as string);

  const creditCard = debtInventory.find((d) => d.termsSummary === "credit card");
  if (!creditCard) {
    return [
      makeFinding({
        questionId: "q5_unexpected_reaction",
        statedAnswer: stated,
        observedPattern: "No credit card linked yet, so there's no way to check this against real shocks.",
        verdict: "unverified",
        confidence: "low",
      }),
    ];
  }

  const carriesBalance = creditCard.balance.value > 0;
  if (stated === "handle_it" && carriesBalance) {
    return [
      makeFinding({
        questionId: "q5_unexpected_reaction",
        statedAnswer: stated,
        observedPattern: `There's an ongoing balance of about $${Math.round(creditCard.balance.value)} on ${creditCard.label}.`,
        verdict: "contradicted",
        confidence: "medium",
      }),
    ];
  }
  if (stated === "credit_card" && carriesBalance) {
    return [
      makeFinding({
        questionId: "q5_unexpected_reaction",
        statedAnswer: stated,
        observedPattern: `That matches what's showing up — an ongoing balance on ${creditCard.label}.`,
        verdict: "confirmed",
        confidence: "medium",
      }),
    ];
  }
  return [
    makeFinding({
      questionId: "q5_unexpected_reaction",
      statedAnswer: stated,
      observedPattern: "Nothing in the data clearly confirms or contradicts this yet.",
      verdict: "unverified",
      confidence: "low",
    }),
  ];
}

/**
 * Q6 (risk tolerance), Q7 (confidence/literacy) and Q8 (coaching style) have
 * no reliable transaction-level signal by themselves — they stay explicitly
 * unverified here. Q6/Q7 get calibrated by objective 8's ongoing process;
 * Q8 gets tested against real behavior at the first permission checkpoint
 * (objective 10), not here.
 */
function alwaysUnverified(profile: ReconciledBaselineProfile): ReconciliationFinding[] {
  const findings: ReconciliationFinding[] = [];
  for (const qId of ["q6_risk_tolerance", "q7_confidence", "q8_coaching_style"]) {
    const answer = findAnswer(profile, qId);
    if (!answer) continue;
    const already = profile.reconciliationLog.find((f) => f.relatedOnboardingQuestionId === qId);
    if (already) continue;
    findings.push(
      makeFinding({
        questionId: qId,
        statedAnswer: answer.otherText ?? answer.value,
        observedPattern: "No reliable data signal for this yet — needs more real-world signal over time.",
        verdict: "unverified",
        confidence: "low",
      })
    );
  }
  return findings;
}

/** Recurring patterns in the data with no corresponding Part 1 answer at all. */
function reverseScanUnflaggedFindings(
  profile: ReconciledBaselineProfile,
  spendingMap: SpendingMapResult,
  debtInventory: DebtLineItem[]
): ReconciliationFinding[] {
  const findings: ReconciliationFinding[] = [];
  const mentionedCategories = (findAnswer(profile, "q4_protected_spending")?.value ?? []) as string[];

  for (const tag of spendingMap.tags) {
    if (tag.tag.value !== "drift") continue;
    const mentioned = mentionedCategories.some(
      (m) => tag.category.toLowerCase().includes(m.toLowerCase()) || m.toLowerCase().includes(tag.category.toLowerCase())
    );
    if (mentioned) continue;
    findings.push(
      makeFinding({
        observedPattern: `"${tag.category}" has been trending upward and wasn't mentioned as something you're protecting — worth a look.`,
        verdict: "unverified",
        confidence: tag.tag.confidence,
      })
    );
  }

  // A debt being paid at (or near) minimum-only while carrying a high APR is
  // actively costing money every cycle — this jumps the disclosure queue
  // (objective 4) regardless of onboarding answers.
  for (const debt of debtInventory) {
    const payingMinimumOnly = debt.currentPayment.value <= debt.minimumPayment.value * 1.1;
    if (payingMinimumOnly && debt.apr.value >= 15) {
      findings.push(
        makeFinding({
          observedPattern: `${debt.label} is carrying a ${debt.apr.value}% APR and is only being paid close to the minimum — that's costing real money every month it continues.`,
          verdict: "unverified",
          confidence: "high",
          costingMoneyEachCycle: true,
        })
      );
    }
  }

  return findings;
}

function makeFinding(partial: {
  questionId?: string;
  statedAnswer?: string | string[];
  observedPattern: string;
  verdict: ReconciliationFinding["verdict"];
  confidence: ReconciliationFinding["confidence"];
  costingMoneyEachCycle?: boolean;
}): ReconciliationFinding {
  return {
    id: nanoid(10),
    createdAt: new Date().toISOString(),
    relatedOnboardingQuestionId: partial.questionId,
    statedAnswer: partial.statedAnswer,
    observedPattern: partial.observedPattern,
    verdict: partial.verdict,
    confidence: partial.confidence,
    costingMoneyEachCycle: partial.costingMoneyEachCycle ?? false,
  };
}
