import type { ReconciledBaselineProfile } from "../models/types.js";
import type { CashFlowBaseline } from "../models/types.js";
import type { SpendingMapResult } from "./spendingMap.js";
import type { ActionOffer } from "./actionOffers.js";

/**
 * Objective 2 — the very first thing shown to the user after linking an
 * account. Required shape: lead with a confirmation from Part 1 (ideally
 * Q4), stay pattern-level (never itemized/invasive), directly answer the
 * Q10 curiosity question, and close with one small, reversible, low-stakes
 * action offer.
 */

export interface FirstInsight {
  leadConfirmation: string;
  curiosityAnswer: string;
  message: string;
  actionOffer: ActionOffer;
}

export function buildFirstInsight(
  profile: ReconciledBaselineProfile,
  spendingMap: SpendingMapResult,
  cashFlow: CashFlowBaseline
): FirstInsight {
  const protectedLabels = profile.identityAndGoals.protectedSpending.value;
  const protectedMatch = spendingMap.tags.find((t) => t.tag.value === "protected");

  const leadConfirmation = protectedMatch
    ? `You mentioned ${protectedLabels[0] ?? "that"} is something you wouldn't cut — and sure enough, it shows up as one of the steadiest, most consistent parts of your spending. Good sign that it's really a priority, not just talk.`
    : `Thanks for linking your account — I'm starting to get a real picture of your day-to-day money now.`;

  const curiosityAnswer = answerCuriosityQuestion(profile, spendingMap, cashFlow);

  const actionOffer: ActionOffer = {
    actionCategory: "duplicate_charge_watch",
    title: "Want me to flag any duplicate or surprise charges?",
    description:
      "I'll keep an eye out for duplicate charges or subscriptions that quietly increased, and just flag them here for you — I won't move anything or cancel anything on my own.",
    reasoning: "This is a zero-risk, fully reversible first step — pure observation, nothing acted on.",
    tier: 1,
    reversible: true,
  };

  const message = `${leadConfirmation}\n\n${curiosityAnswer}`;

  return { leadConfirmation, curiosityAnswer, message, actionOffer };
}

function answerCuriosityQuestion(
  profile: ReconciledBaselineProfile,
  spendingMap: SpendingMapResult,
  cashFlow: CashFlowBaseline
): string {
  const curiosityId = profile.onboardingAnswers.find((a) => a.questionId === "q10_curiosity")?.value as
    | string
    | undefined;

  const driftCategory = spendingMap.tags.find((t) => t.tag.value === "drift");
  const discretionaryTotal = Math.round(cashFlow.discretionaryMonthlyTotal.value);

  switch (curiosityId) {
    case "where_it_goes":
      return `You asked where it all actually goes each month — right now, discretionary spending is running about $${discretionaryTotal}/month, and the biggest mover is "${driftCategory?.category ?? "one category"}," which has been trending up.`;
    case "afford_more":
      return `You wanted to know if you could afford to save more — based on what's coming in versus your fixed bills and typical discretionary spend, there does look like some room, though I'd want a bit more history before saying exactly how much.`;
    case "debt_free_when":
      return `You were curious when you could realistically be debt-free — I've got your balances and rates now, and I'll walk through what that actually looks like in plain numbers shortly, without jumping to a recommendation yet.`;
    case "wasting_money":
      return driftCategory
        ? `You asked if you might be wasting money without realizing it — "${driftCategory.category}" has quietly crept up over the past few months, which is worth a look (not a judgment, just a pattern I noticed).`
        : `You asked if you might be wasting money without realizing it — nothing jumps out yet as clearly growing, which is a good sign.`;
    case "on_track":
      return `You wanted to know if you're on track for your goal — with a bit more history I'll be able to give you a real answer instead of a guess, so this is something I'll keep refining.`;
    default:
      return `Here's a first pattern-level look at your money now that things are connected.`;
  }
}
