import type { PlaidAdapter } from "../adapters/plaid/PlaidAdapter.interface.js";
import type { ReconciledBaselineProfile } from "../models/types.js";
import { buildCashFlowBaseline, buildDebtInventory } from "./baseline.js";
import { buildSpendingMap, type SpendingMapResult } from "./spendingMap.js";
import { reconcileStatedVsBehavior } from "./reconcile.js";
import { detectAnomalies } from "./anomalyDetection.js";
import { isOnboardingComplete } from "../onboarding/onboardingService.js";

/**
 * Objective 9 — orchestrates objectives 1, 3, 5, 7 into an update of the
 * living Reconciled Baseline Profile, and gates `reconciliationComplete`
 * (which the Strategy-Resolution Engine, Section 7, requires before it will
 * run at all).
 */

export interface ReconciliationRunResult {
  profile: ReconciledBaselineProfile;
  spendingMap: SpendingMapResult;
}

export async function runReconciliationPipeline(
  profile: ReconciledBaselineProfile,
  plaidAdapter: PlaidAdapter
): Promise<ReconciliationRunResult> {
  const endDate = new Date().toISOString().slice(0, 10);
  const startDate = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);

  let allTransactions: Awaited<ReturnType<PlaidAdapter["getTransactions"]>> = [];
  let allLiabilities: Awaited<ReturnType<PlaidAdapter["getLiabilities"]>> = [];
  let allAccounts: Awaited<ReturnType<PlaidAdapter["getAccounts"]>> = [];

  for (const account of profile.linkedAccounts) {
    const accessToken = account.plaidItemId; // demo: item id doubles as the stored access token reference
    const [accounts, transactions, liabilities] = await Promise.all([
      plaidAdapter.getAccounts(accessToken),
      plaidAdapter.getTransactions(accessToken, { startDate, endDate }),
      plaidAdapter.getLiabilities(accessToken),
    ]);
    allAccounts = accounts;
    allTransactions = transactions;
    allLiabilities = liabilities;
  }

  // Objective 1
  profile.cashFlow = buildCashFlowBaseline(allTransactions);
  profile.debtInventory = buildDebtInventory(allAccounts, allLiabilities);

  // Objective 5
  const spendingMap = buildSpendingMap(allTransactions, profile.identityAndGoals.protectedSpending.value);
  mergeSpendingMap(profile, spendingMap);

  // Objective 3
  const findings = reconcileStatedVsBehavior(profile, spendingMap, profile.debtInventory);
  mergeFindings(profile, findings);

  // Objective 7
  const anomalies = detectAnomalies(allTransactions, profile.anomalyLog);
  profile.anomalyLog.push(...anomalies);

  // Gate for Section 7's Strategy-Resolution Engine.
  profile.reconciliationComplete =
    isOnboardingComplete(profile) && profile.linkedAccounts.length > 0 && profile.cashFlow.incomeSources.length > 0;

  return { profile, spendingMap };
}

function mergeSpendingMap(profile: ReconciledBaselineProfile, result: SpendingMapResult): void {
  for (const tag of result.tags) {
    const existing = profile.spendingMap.find((t) => t.category === tag.category);
    if (!existing) {
      profile.spendingMap.push(tag);
    } else {
      // Preserve reinforcement/correction counters (Section 5) across reruns;
      // only refresh the trend read and inferred ceiling.
      existing.trendSignature = tag.trendSignature;
      existing.personalCeilingMonthly = tag.personalCeilingMonthly;
      if (existing.tag.source === "inferred" || existing.tag.source === "unverified") {
        existing.tag = tag.tag;
      }
    }
  }
}

function mergeFindings(
  profile: ReconciledBaselineProfile,
  incoming: ReturnType<typeof reconcileStatedVsBehavior>
): void {
  for (const finding of incoming) {
    const dup = profile.reconciliationLog.find(
      (f) =>
        f.relatedOnboardingQuestionId === finding.relatedOnboardingQuestionId &&
        f.observedPattern === finding.observedPattern
    );
    if (!dup) profile.reconciliationLog.push(finding);
  }
}

// ---------------------------------------------------------------------------
// User-facing simplified view ("here's what I understand about you so far")
// ---------------------------------------------------------------------------

export interface SimplifiedProfileView {
  goals: { label: string; value: string; confidence: string }[];
  protectedSpending: string[];
  cashFlowSummary: string;
  debtSummary: string[];
  riskAndLiteracy: { risk: string; literacy: string; note?: string };
  openQuestions: number;
}

export function buildSimplifiedProfileView(profile: ReconciledBaselineProfile): SimplifiedProfileView {
  const g = profile.identityAndGoals;
  return {
    goals: [
      { label: "Working toward", value: g.primaryGoal.value, confidence: g.primaryGoal.confidence },
      { label: "Success looks like", value: g.successDefinition.value, confidence: g.successDefinition.confidence },
    ],
    protectedSpending: g.protectedSpending.value,
    cashFlowSummary: `About $${Math.round(profile.cashFlow.netMonthlyFlow.value)}/month net after fixed bills and typical discretionary spending.`,
    debtSummary: profile.debtInventory.map(
      (d) => `${d.label}: $${d.balance.value.toLocaleString()} at ${d.apr.value}% APR`
    ),
    riskAndLiteracy: {
      risk: profile.riskAndLiteracy.riskTolerance.value,
      literacy: profile.riskAndLiteracy.literacyLevel.value,
      note: profile.riskAndLiteracy.statedVsObservedDivergence,
    },
    openQuestions: profile.reconciliationLog.filter((f) => !f.deliveredAt).length,
  };
}
