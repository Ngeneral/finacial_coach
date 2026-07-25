import { field, type OnboardingAnswer, type ReconciledBaselineProfile } from "../models/types.js";
import { ONBOARDING_QUESTIONS } from "./questions.js";

export function getQuestionSet() {
  return ONBOARDING_QUESTIONS;
}

/**
 * Records one onboarding answer and, where the question maps directly onto
 * an identity/goals field, writes it into the profile as "stated" evidence.
 * Everything here starts life as `stated` — Section 4 objective 3 is what
 * later checks it against real behavior and upgrades/contradicts it.
 */
export function recordOnboardingAnswer(
  profile: ReconciledBaselineProfile,
  answer: OnboardingAnswer
): ReconciledBaselineProfile {
  profile.onboardingAnswers = profile.onboardingAnswers.filter((a) => a.questionId !== answer.questionId);
  profile.onboardingAnswers.push(answer);

  const value = answer.otherText ?? answer.value;
  const g = profile.identityAndGoals;

  switch (answer.questionId) {
    case "q1_goal":
      g.primaryGoal = field(value as string, "stated", "medium");
      break;
    case "q2_doing_well":
      g.successDefinition = field(value as string, "stated", "medium");
      break;
    case "q3_stress_trigger":
      g.stressTrigger = field(value as string, "stated", "medium");
      break;
    case "q4_protected_spending":
      g.protectedSpending = field(
        Array.isArray(value) ? value : [value as string],
        "stated",
        "medium"
      );
      break;
    case "q5_unexpected_reaction":
      g.unexpectedExpenseReaction = field(value as string, "stated", "medium");
      break;
    case "q6_risk_tolerance":
      // stated only — objective 8 requires this to be calibrated against
      // real behavior before it's trusted, so confidence stays low here.
      profile.riskAndLiteracy.riskTolerance = field(
        mapStatedRisk(value as string),
        "stated",
        "low"
      );
      break;
    case "q7_confidence":
      // literacy is calibrated from engagement, not self-report, per
      // objective 8 — record the stated signal but keep it low-confidence.
      profile.riskAndLiteracy.literacyLevel = field(
        mapStatedConfidenceToLiteracy(value as string),
        "stated",
        "low"
      );
      break;
    case "q8_coaching_style":
      g.coachingStyle = field(
        (value as string) as
          | "planner"
          | "tell_me_what_to_do"
          | "learn_as_i_go"
          | "handle_it_for_me",
        "stated",
        "medium"
      );
      break;
    case "q9_usefulness_drivers":
      g.usefulnessDrivers = field(
        Array.isArray(value) ? value : [value as string],
        "stated",
        "medium"
      );
      break;
    case "q10_curiosity":
      g.curiosityQuestion = field(value as string, "stated", "medium");
      break;
  }

  return profile;
}

function mapStatedRisk(v: string): "conservative" | "moderate" | "aggressive" | "unverified" {
  if (v === "very_cautious") return "conservative";
  if (v === "somewhat_cautious") return "conservative";
  if (v === "balanced") return "moderate";
  if (v === "risk_seeking") return "aggressive";
  return "unverified";
}

function mapStatedConfidenceToLiteracy(v: string): "beginner" | "intermediate" | "advanced" {
  if (v === "very_confident") return "advanced";
  if (v === "mostly_confident") return "intermediate";
  return "beginner";
}

export function isOnboardingComplete(profile: ReconciledBaselineProfile): boolean {
  const answeredIds = new Set(profile.onboardingAnswers.map((a) => a.questionId));
  return ONBOARDING_QUESTIONS.every((q) => answeredIds.has(q.id));
}
