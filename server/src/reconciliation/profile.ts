import type { PlaidAdapter } from "../adapters/plaid/PlaidAdapter.interface.js";
import type { ReconciledBaselineProfile } from "../models/types.js";
import { buildCashFlowBaseline, buildDebtInventory } from "./baseline.js";
import { buildSpendingMap, type SpendingMapResult } from "./spendingMap.js";
import { reconcileStatedVsBehavior } from "./reconcile.js";
import { detectAnomalies } from "./anomalyDetection.js";
import { isOnboardingComplete } from "../onboarding/onboardingService.js";
import { detectAccountExpansionOpportunities } from "./accountExpansion.js";
import { maybeOfferCreditBureauConsent } from "../creditBureau/creditBureauConsent.js";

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

  type AccountRow = Awaited<ReturnType<PlaidAdapter["getAccounts"]>>[number];
  type TransactionRow = Awaited<ReturnType<PlaidAdapter["getTransactions"]>>[number];
  type LiabilityRow = Awaited<ReturnType<PlaidAdapter["getLiabilities"]>>[number];

  // Only accounts the user has actually linked ever feed the baseline —
  // a Plaid Item can carry more accounts than the user chose to share
  // (Section 3: onboarding links checking/savings only; a credit card or
  // loan on the same item isn't visible to us until a contextual prompt
  // gets accepted), so everything the adapter returns is filtered down to
  // `profile.linkedAccounts` before it touches any objective below.
  //
  // Each distinct link (onboarding, then a later contextual-prompt link)
  // can be its own Plaid Item, so we fetch per item and dedupe by id —
  // necessary because a mock/sandbox item can echo back accounts another
  // item already reported.
  const linkedAccountIds = new Set(profile.linkedAccounts.map((a) => a.plaidAccountId));
  const uniqueItemIds = [...new Set(profile.linkedAccounts.map((a) => a.plaidItemId))];

  const accountsById = new Map<string, AccountRow>();
  const transactionsById = new Map<string, TransactionRow>();
  const liabilitiesByAccountId = new Map<string, LiabilityRow>();

  for (const itemId of uniqueItemIds) {
    const accessToken = itemId; // demo: item id doubles as the stored access token reference
    const [accounts, transactions, liabilities] = await Promise.all([
      plaidAdapter.getAccounts(accessToken),
      plaidAdapter.getTransactions(accessToken, { startDate, endDate }),
      plaidAdapter.getLiabilities(accessToken),
    ]);
    for (const a of accounts) if (linkedAccountIds.has(a.accountId)) accountsById.set(a.accountId, a);
    for (const t of transactions) if (linkedAccountIds.has(t.accountId)) transactionsById.set(t.id, t);
    for (const l of liabilities) if (linkedAccountIds.has(l.accountId)) liabilitiesByAccountId.set(l.accountId, l);
  }

  const allAccounts = [...accountsById.values()];
  const allTransactions = [...transactionsById.values()];
  const allLiabilities = [...liabilitiesByAccountId.values()];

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

  // Section 3 — a recurring payment in checking to an account kind that
  // isn't linked yet becomes a contextual expansion prompt, not a blanket ask.
  const expansionPrompts = detectAccountExpansionOpportunities(profile, profile.cashFlow.fixedObligations);
  profile.accountExpansionPrompts.push(...expansionPrompts);

  // Section 3 — credit bureau consent eligibility. This only ever updates
  // the eligibility flag; it never auto-surfaces the actual offer (see
  // creditBureauConsent.ts for why) and never touches a decision the user
  // already made.
  maybeOfferCreditBureauConsent(profile);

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
