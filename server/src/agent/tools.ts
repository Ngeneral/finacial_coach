import type Anthropic from "@anthropic-ai/sdk";
import type { ReconciledBaselineProfile } from "../models/types.js";
import { buildSimplifiedProfileView } from "../reconciliation/profile.js";
import { getNextFindingToDeliver, markFindingDelivered, recordFindingResponse } from "../reconciliation/disclosurePacing.js";
import { getNextAnomalyToAsk, buildNeutralAnomalyPrompt, resolveAnomalyWithUserExplanation } from "../reconciliation/anomalyDetection.js";
import { buildDebtFactsPresentation } from "../reconciliation/debtStrategy.js";
import { buildFirstInsight } from "../reconciliation/firstInsight.js";
import { buildSpendingMap } from "../reconciliation/spendingMap.js";
import { reinforceTag, correctTag, detectCrossCategoryTensions } from "../preferenceModel/preferenceModel.js";
import { recordFirstCheckpoint } from "../reconciliation/permissionCheckpoint.js";
import { logAutonomyAction } from "../autonomy/trustDynamics.js";
import { getCategoryState, ACTION_CATEGORY_REGISTRY } from "../autonomy/tiers.js";
import { resolveDebtVsAlternativeUse, ProfileNotReconciledError } from "../strategyEngine/strategyResolutionEngine.js";
import { getNextExpansionPromptToShow, markExpansionPromptDelivered, dismissExpansionPrompt } from "../reconciliation/accountExpansion.js";
import { offerCreditBureauConsent, recordCreditBureauConsentResponse } from "../creditBureau/creditBureauConsent.js";

/**
 * Tool-calling surface for the agent orchestration layer. Every tool reads
 * or writes the live Reconciled Baseline Profile — the model is never
 * handed a raw transaction dump to reason over directly; it goes through
 * these structured, provenance-preserving operations instead.
 */

export const AGENT_TOOLS: Anthropic.Tool[] = [
  {
    name: "get_profile_summary",
    description:
      "Get the user's current simplified Reconciled Baseline Profile: goals, protected spending, cash-flow summary, debt summary, risk/literacy, and count of open reconciliation questions.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_next_reconciliation_finding",
    description:
      "Get the next reconciliation finding (confirmation or open question) that pacing rules say is ready to deliver. Returns null if none is ready right now (e.g. still waiting on the user's response to the last one).",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "mark_finding_delivered",
    description: "Mark a reconciliation finding as delivered after you've presented it to the user in this turn.",
    input_schema: {
      type: "object",
      properties: { findingId: { type: "string" } },
      required: ["findingId"],
    },
  },
  {
    name: "record_finding_response",
    description: "Record how the user responded to a delivered reconciliation finding.",
    input_schema: {
      type: "object",
      properties: {
        findingId: { type: "string" },
        response: { type: "string", enum: ["confirmed", "corrected", "no_response"] },
      },
      required: ["findingId", "response"],
    },
  },
  {
    name: "get_next_anomaly_to_ask",
    description: "Get the next anomaly (if any) that needs a neutral, non-presumptive question asked about it. Only one is ever surfaced at a time.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "record_anomaly_response",
    description: "Record the user's explanation for an anomaly, and whether it turned out to be an ongoing pattern rather than one-time.",
    input_schema: {
      type: "object",
      properties: {
        anomalyId: { type: "string" },
        explanation: { type: "string" },
        isOngoingPattern: { type: "boolean" },
      },
      required: ["anomalyId", "explanation", "isOngoingPattern"],
    },
  },
  {
    name: "get_debt_facts",
    description: "Get the itemized, plain-language debt facts presentation (objective 6) — balances, real monthly interest cost, and current payments. Never a collapsed total.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_first_insight",
    description: "Get the first post-linking insight (objective 2): a Part-1 confirmation, a direct answer to the user's Q10 curiosity answer, and one small reversible action offer.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "reinforce_spending_tag",
    description: "The user explicitly confirmed a spending category's tag (e.g. confirmed it really is protected). Strengthens that tag.",
    input_schema: {
      type: "object",
      properties: { category: { type: "string" } },
      required: ["category"],
    },
  },
  {
    name: "correct_spending_tag",
    description: "The user explicitly corrected a spending category's tag (e.g. converted 'protected' into an active negotiation target).",
    input_schema: {
      type: "object",
      properties: {
        category: { type: "string" },
        newValue: { type: "string", enum: ["protected", "negotiable_candidate", "drift", "likely_intentional_unconfirmed"] },
      },
      required: ["category", "newValue"],
    },
  },
  {
    name: "record_first_permission_checkpoint",
    description: "Record the user's accept/decline on the very first action offer (objective 10). Only call this once, for the first offer ever made.",
    input_schema: {
      type: "object",
      properties: {
        actionCategory: { type: "string" },
        outcome: { type: "string", enum: ["accepted", "declined"] },
        declineReason: { type: "string", enum: ["too_soon", "prefer_control", "did_not_understand", "other"] },
        declineReasonText: { type: "string" },
      },
      required: ["actionCategory", "outcome"],
    },
  },
  {
    name: "log_autonomy_action",
    description: "Log any subsequent (post-first-checkpoint) Tier 1/2/3 action offer outcome. Updates the per-category trust ledger.",
    input_schema: {
      type: "object",
      properties: {
        actionCategory: { type: "string" },
        tier: { type: "number", enum: [1, 2, 3] },
        trigger: { type: "string" },
        reasoning: { type: "string" },
        outcome: { type: "string", enum: ["accepted", "declined", "opted_out", "reversed"] },
      },
      required: ["actionCategory", "tier", "trigger", "reasoning", "outcome"],
    },
  },
  {
    name: "get_next_account_expansion_prompt",
    description:
      "Get the next contextual account-linking prompt (Section 3) — e.g. a recurring credit-card payment seen in checking with no credit card linked yet. Returns null if none is pending. Only ever surface one at a time, and never as a blanket 'link everything' ask.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "mark_expansion_prompt_delivered",
    description: "Mark an account-expansion prompt as delivered after presenting it to the user this turn.",
    input_schema: {
      type: "object",
      properties: { promptId: { type: "string" } },
      required: ["promptId"],
    },
  },
  {
    name: "dismiss_expansion_prompt",
    description: "The user doesn't want to link that account right now. This never gets re-asked automatically.",
    input_schema: {
      type: "object",
      properties: { promptId: { type: "string" } },
      required: ["promptId"],
    },
  },
  {
    name: "get_credit_bureau_offer",
    description:
      "Surface the credit-bureau soft-pull consent offer (Section 3) if the profile is currently eligible (debt is showing as an active concern). Returns an error/null if not eligible or already offered/decided — never push this on your own judgment outside of what this tool reports.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "record_credit_bureau_consent",
    description: "Record the user's yes/no on the credit-bureau soft-pull offer. Only call this right after presenting the offer from get_credit_bureau_offer.",
    input_schema: {
      type: "object",
      properties: { granted: { type: "boolean" } },
      required: ["granted"],
    },
  },
  {
    name: "run_strategy_resolution",
    description:
      "Run the three-layer Strategy-Resolution Engine on a debt-vs-alternative-use question. Only works once the profile is fully reconciled — will return an error otherwise, which should be explained to the user plainly (more history is needed first), never worked around.",
    input_schema: {
      type: "object",
      properties: {
        debtId: { type: "string" },
        monthlyAmountAvailable: { type: "number" },
        assumedAlternativeReturnPercent: { type: "number" },
      },
      required: ["debtId", "monthlyAmountAvailable", "assumedAlternativeReturnPercent"],
    },
  },
];

export async function dispatchTool(profile: ReconciledBaselineProfile, name: string, input: any): Promise<unknown> {
  switch (name) {
    case "get_profile_summary":
      return buildSimplifiedProfileView(profile);

    case "get_next_reconciliation_finding":
      return getNextFindingToDeliver(profile) ?? { message: "No finding ready to deliver right now." };

    case "mark_finding_delivered":
      return markFindingDelivered(profile, input.findingId) ?? { error: "Finding not found." };

    case "record_finding_response":
      return recordFindingResponse(profile, input.findingId, input.response) ?? { error: "Finding not found." };

    case "get_next_anomaly_to_ask": {
      const anomaly = getNextAnomalyToAsk(profile);
      if (!anomaly) return { message: "No anomaly needs asking about right now." };
      return { anomaly, prompt: buildNeutralAnomalyPrompt(anomaly) };
    }

    case "record_anomaly_response":
      return (
        resolveAnomalyWithUserExplanation(profile, input.anomalyId, input.explanation, input.isOngoingPattern) ?? {
          error: "Anomaly not found.",
        }
      );

    case "get_debt_facts":
      return buildDebtFactsPresentation(profile, profile.debtInventory);

    case "get_first_insight": {
      const spendingMap = buildSpendingMap(
        [], // insight is built off the already-persisted spendingMap/cashFlow; transactions not needed again here
        profile.identityAndGoals.protectedSpending.value
      );
      spendingMap.tags = profile.spendingMap;
      return buildFirstInsight(profile, spendingMap, profile.cashFlow);
    }

    case "reinforce_spending_tag":
      return reinforceTag(profile, input.category) ?? { error: "Category not found." };

    case "correct_spending_tag": {
      const result = correctTag(profile, input.category, input.newValue) ?? { error: "Category not found." };
      detectCrossCategoryTensions(profile);
      return result;
    }

    case "record_first_permission_checkpoint": {
      const def = ACTION_CATEGORY_REGISTRY[input.actionCategory];
      const offer = {
        actionCategory: input.actionCategory,
        title: def?.description ?? input.actionCategory,
        description: def?.description ?? "",
        reasoning: def?.description ?? "",
        tier: 1 as const,
        reversible: true as const,
      };
      return recordFirstCheckpoint(profile, offer, input.outcome, input.declineReason, input.declineReasonText);
    }

    case "log_autonomy_action":
      return logAutonomyAction(profile, {
        actionCategory: input.actionCategory,
        tier: input.tier,
        trigger: input.trigger,
        reasoning: input.reasoning,
        outcome: input.outcome,
      });

    case "get_next_account_expansion_prompt":
      return getNextExpansionPromptToShow(profile) ?? { message: "No account-linking prompt pending right now." };

    case "mark_expansion_prompt_delivered":
      return markExpansionPromptDelivered(profile, input.promptId) ?? { error: "Prompt not found." };

    case "dismiss_expansion_prompt":
      return dismissExpansionPrompt(profile, input.promptId) ?? { error: "Prompt not found." };

    case "get_credit_bureau_offer":
      return offerCreditBureauConsent(profile) ?? { message: "Not currently eligible to be offered." };

    case "record_credit_bureau_consent":
      await recordCreditBureauConsentResponse(profile, input.granted);
      return profile.creditBureauConsent;

    case "run_strategy_resolution": {
      try {
        return resolveDebtVsAlternativeUse(profile, {
          debtId: input.debtId,
          monthlyAmountAvailable: input.monthlyAmountAvailable,
          assumedAlternativeReturnPercent: input.assumedAlternativeReturnPercent,
        });
      } catch (err) {
        if (err instanceof ProfileNotReconciledError) {
          return { error: err.message };
        }
        throw err;
      }
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}

export function getCategoryStateSnapshot(profile: ReconciledBaselineProfile, actionCategory: string) {
  return getCategoryState(profile, actionCategory);
}
