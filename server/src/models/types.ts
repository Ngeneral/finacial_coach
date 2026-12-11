/**
 * Core domain types for the Reconciled Baseline Profile and everything that
 * hangs off it. Every "fact" the agent knows about a user is expressed as a
 * Field<T> so provenance and confidence travel with the value everywhere —
 * nothing in this system is allowed to collapse into a bare primitive once
 * it crosses from raw data into something the agent reasons or acts on.
 */

export type Source = "stated" | "confirmed" | "inferred" | "unverified";

export type Confidence = "low" | "medium" | "high";

export interface Field<T> {
  value: T;
  source: Source;
  confidence: Confidence;
  lastUpdated: string; // ISO timestamp
  lastReinforced?: string; // ISO timestamp of most recent confirming signal
  evidence?: string[]; // short human-readable trail, e.g. "confirmed 2026-06-01 after Tier 1 offer"
}

export function field<T>(
  value: T,
  source: Source,
  confidence: Confidence,
  evidence?: string[]
): Field<T> {
  const now = new Date().toISOString();
  return { value, source, confidence, lastUpdated: now, evidence };
}

// ---------------------------------------------------------------------------
// Onboarding (Section 2)
// ---------------------------------------------------------------------------

export type OnboardingAnswerValue = string | string[];

export interface OnboardingAnswer {
  questionId: string;
  value: OnboardingAnswerValue; // single string for single-select, string[] for multi-select
  otherText?: string;
  answeredAt: string;
}

// ---------------------------------------------------------------------------
// Accounts / linked institutions (Section 3)
// ---------------------------------------------------------------------------

export type AccountKind = "checking" | "savings" | "credit_card" | "loan" | "investment";

export interface LinkedAccount {
  id: string;
  plaidAccountId: string;
  plaidItemId: string;
  institutionName: string;
  kind: AccountKind;
  mask: string;
  linkedAt: string;
  // context that motivated the link, for transparency ("why did I link this")
  linkTrigger: "onboarding" | "contextual_prompt" | "user_initiated";
}

// ---------------------------------------------------------------------------
// Cash flow baseline (Objective 1)
// ---------------------------------------------------------------------------

export interface IncomeSource {
  id: string;
  label: string;
  amount: Field<number>;
  regularity: Field<"weekly" | "biweekly" | "semimonthly" | "monthly" | "irregular">;
}

export interface RecurringObligation {
  id: string;
  label: string;
  amount: Field<number>;
  cadence: Field<string>; // e.g. "monthly on the 3rd"
  category: string;
}

export interface CashFlowBaseline {
  incomeSources: IncomeSource[];
  fixedObligations: RecurringObligation[];
  discretionaryMonthlyTotal: Field<number>;
  netMonthlyFlow: Field<number>;
}

// ---------------------------------------------------------------------------
// Discretionary spending map (Objective 5 / Section 5)
// ---------------------------------------------------------------------------

export type SpendingTag = "protected" | "negotiable_candidate" | "drift" | "likely_intentional_unconfirmed";

export interface SpendingCategoryTag {
  category: string;
  tag: Field<SpendingTag>;
  // relative threshold: this user's own ceiling for this category, not a global rule
  personalCeilingMonthly?: Field<number>;
  trendSignature?: "stable" | "steepening" | "irregular";
  reinforcementCount: number; // confirmations that strengthened this tag
  correctionCount: number; // times the user converted this tag to something else
}

// ---------------------------------------------------------------------------
// Debt inventory (Objective 6) — always itemized, never collapsed
// ---------------------------------------------------------------------------

export interface DebtLineItem {
  id: string;
  label: string;
  balance: Field<number>;
  apr: Field<number>;
  minimumPayment: Field<number>;
  currentPayment: Field<number>;
  termsSummary?: string;
  monthlyRealCost: Field<number>; // balance * apr / 12, in plain dollars
}

// ---------------------------------------------------------------------------
// Risk tolerance & literacy (Objective 8)
// ---------------------------------------------------------------------------

export interface RiskLiteracyProfile {
  riskTolerance: Field<"conservative" | "moderate" | "aggressive" | "unverified">;
  literacyLevel: Field<"beginner" | "intermediate" | "advanced">;
  statedVsObservedDivergence?: string; // human-readable note when they diverge meaningfully
}

// ---------------------------------------------------------------------------
// Reconciliation log (Objective 3 / 4)
// ---------------------------------------------------------------------------

export type ReconciliationVerdict = "confirmed" | "contradicted" | "unverified";

export interface ReconciliationFinding {
  id: string;
  createdAt: string;
  relatedOnboardingQuestionId?: string; // absent for "unflagged findings" (reverse scan)
  statedAnswer?: OnboardingAnswerValue;
  observedPattern: string; // plain-language description of what the data shows
  verdict: ReconciliationVerdict;
  confidence: Confidence;
  costingMoneyEachCycle: boolean; // urgency jump-the-queue flag
  deliveredAt?: string;
  deliveredAs?: "confirmation" | "open_question"; // contradictions are always open questions
  userResponse?: "confirmed" | "corrected" | "no_response";
  userResponseAt?: string;
}

// ---------------------------------------------------------------------------
// Anomaly log (Objective 7)
// ---------------------------------------------------------------------------

export type AnomalyStatus =
  | "self_resolved"
  | "pending_user_input"
  | "explained_one_time"
  | "reclassified_ongoing";

export interface AnomalyEvent {
  id: string;
  createdAt: string;
  description: string; // neutral, no guessed category
  deviationFromBaseline: string; // e.g. "3.2x this user's typical single withdrawal"
  status: AnomalyStatus;
  selfResolutionReason?: string; // e.g. "matches prior-year tax refund timing"
  userExplanation?: string;
  reclassifiedInto?: { kind: "spending_map" | "debt_inventory"; refId: string };
}

// ---------------------------------------------------------------------------
// Autonomy / permission history (Section 6)
// ---------------------------------------------------------------------------

export type AutonomyTier = 1 | 2 | 3;

export interface ActionCategoryState {
  actionCategory: string; // e.g. "minimum_payment_autopay", "discretionary_sweep"
  tier: AutonomyTier;
  boundary?: ActionBoundary;
  consecutiveAccepted: number;
  lastActivityAt: string;
  trustDecayedAt?: string;
}

export interface ActionBoundary {
  percentageOf: "income" | "discretionary_flow";
  percentageLimit: number; // e.g. 0.1 for 10%
  hardDollarCeiling: number; // absolute backstop regardless of percentage math
  namedGoalId?: string; // for Tier 2 "sweep into this named goal" boundaries
}

export type AutonomyOutcome = "accepted" | "declined" | "opted_out" | "reversed";

export interface AutonomyLogEntry {
  id: string;
  createdAt: string;
  actionCategory: string;
  tier: AutonomyTier;
  trigger: string; // what prompted this
  reasoning: string; // plain-language, tied to something the user said/showed
  outcome: AutonomyOutcome;
  declineReason?: "too_soon" | "prefer_control" | "did_not_understand" | "other";
  declineReasonText?: string;
  noticeWindowSeconds?: number;
}

// ---------------------------------------------------------------------------
// Preference model (Section 5) cross-category tradeoff tracking
// ---------------------------------------------------------------------------

export interface CrossCategoryTension {
  id: string;
  categories: string[];
  description: string;
  createdAt: string;
  surfacedToUser: boolean;
}

// ---------------------------------------------------------------------------
// Account expansion prompts (Section 3) — contextual, not blanket, linking
// ---------------------------------------------------------------------------

export type AccountExpansionStatus = "pending" | "linked" | "dismissed";

export interface AccountExpansionPrompt {
  id: string;
  createdAt: string;
  suggestedKind: "credit_card" | "loan";
  /** The recurring obligation observed in checking that tipped us off — e.g.
   * "Rewards Credit Card Payment" — so the ask can reference something the
   * user's own data actually showed. */
  triggerObligationLabel: string;
  message: string; // the contextual, specific disclosure echo (Section 2/3)
  status: AccountExpansionStatus;
  deliveredAt?: string;
  resolvedAt?: string;
}

// ---------------------------------------------------------------------------
// Credit bureau consent (Section 3) — separate, later, triggered consent
// ---------------------------------------------------------------------------

export type CreditBureauConsentStatus = "not_eligible" | "eligible" | "offered" | "granted" | "declined";

export interface CreditReportSummary {
  pulledAt: string;
  // A mock, illustrative range — never a precise invented score.
  scoreRangeLabel: string;
  tradelineCount: number;
  utilizationNote: string;
}

export interface CreditBureauConsentState {
  status: CreditBureauConsentStatus;
  eligibilityReason?: string; // plain-language, tied to what the profile actually shows
  offeredAt?: string;
  grantedAt?: string;
  declinedAt?: string;
  scope?: string; // what the pull covers, disclosed up front
  report?: CreditReportSummary;
}

// ---------------------------------------------------------------------------
// The Reconciled Baseline Profile (Objective 9) — the living artifact
// ---------------------------------------------------------------------------

export interface ReconciledBaselineProfile {
  userId: string;
  createdAt: string;
  updatedAt: string;

  identityAndGoals: {
    primaryGoal: Field<string>;
    successDefinition: Field<string>;
    stressTrigger: Field<string>;
    protectedSpending: Field<string[]>;
    unexpectedExpenseReaction: Field<string>;
    coachingStyle: Field<"planner" | "tell_me_what_to_do" | "learn_as_i_go" | "handle_it_for_me">;
    curiosityQuestion: Field<string>;
    usefulnessDrivers: Field<string[]>;
  };

  spendingMap: SpendingCategoryTag[];
  cashFlow: CashFlowBaseline;
  debtInventory: DebtLineItem[];
  riskAndLiteracy: RiskLiteracyProfile;

  reconciliationLog: ReconciliationFinding[];
  anomalyLog: AnomalyEvent[];
  autonomyHistory: AutonomyLogEntry[];
  actionCategoryStates: ActionCategoryState[];
  crossCategoryTensions: CrossCategoryTension[];

  linkedAccounts: LinkedAccount[];
  onboardingAnswers: OnboardingAnswer[];
  accountExpansionPrompts: AccountExpansionPrompt[];
  creditBureauConsent: CreditBureauConsentState;

  // gates: the strategy-resolution engine (Section 7) must never run on a
  // partial profile
  reconciliationComplete: boolean;
}
