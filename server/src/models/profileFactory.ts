import { field, type ReconciledBaselineProfile } from "./types.js";

export function createEmptyProfile(userId: string): ReconciledBaselineProfile {
  const now = new Date().toISOString();
  return {
    userId,
    createdAt: now,
    updatedAt: now,
    identityAndGoals: {
      primaryGoal: field("", "unverified", "low"),
      successDefinition: field("", "unverified", "low"),
      stressTrigger: field("", "unverified", "low"),
      protectedSpending: field([], "unverified", "low"),
      unexpectedExpenseReaction: field("", "unverified", "low"),
      coachingStyle: field("learn_as_i_go", "unverified", "low"),
      curiosityQuestion: field("", "unverified", "low"),
      usefulnessDrivers: field([], "unverified", "low"),
    },
    spendingMap: [],
    cashFlow: {
      incomeSources: [],
      fixedObligations: [],
      discretionaryMonthlyTotal: field(0, "unverified", "low"),
      netMonthlyFlow: field(0, "unverified", "low"),
    },
    debtInventory: [],
    riskAndLiteracy: {
      riskTolerance: field("unverified", "stated", "low"),
      literacyLevel: field("beginner", "unverified", "low"),
    },
    reconciliationLog: [],
    anomalyLog: [],
    autonomyHistory: [],
    actionCategoryStates: [],
    crossCategoryTensions: [],
    linkedAccounts: [],
    onboardingAnswers: [],
    accountExpansionPrompts: [],
    creditBureauConsent: { status: "not_eligible" },
    reconciliationComplete: false,
  };
}
