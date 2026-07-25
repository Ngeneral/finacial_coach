import type { DebtLineItem, ReconciledBaselineProfile } from "../models/types.js";

/**
 * Section 7 — Strategy-Resolution Engine. Weighs three layers for any
 * competing-priority question (the canonical example: pay down this debt
 * vs. put the extra money elsewhere). This is not a rules engine that spits
 * out one answer — every layer's reasoning is returned so it can be shown
 * transparently, and the final lean is explicitly a *lean*, not a directive.
 *
 * Guardrail: this only ever runs on a fully reconciled profile. A partial
 * or freshly-onboarded profile has neither reliable cash-flow numbers nor a
 * calibrated risk/stress read, so running this early would produce a
 * confident-sounding answer built on data the system itself doesn't trust
 * yet.
 */

export class ProfileNotReconciledError extends Error {
  constructor() {
    super("Strategy-Resolution Engine requires a fully reconciled profile (profile.reconciliationComplete === true).");
  }
}

export interface LayerReasoning {
  layer: "arbitrage_math" | "second_order_optionality" | "behavioral_psychological";
  summary: string;
  leansToward: "debt_paydown" | "alternative_use" | "neutral";
}

export interface StrategyResolution {
  question: string;
  layers: LayerReasoning[];
  overallLean: "debt_paydown" | "alternative_use" | "neutral";
  plainLanguageSummary: string;
  disclaimer: string;
}

export interface DebtVsAlternativeParams {
  debtId: string;
  monthlyAmountAvailable: number;
  /** Realistic expected return of the alternative use of funds, already
   * adjusted for risk/taxes by the caller — no default is assumed silently. */
  assumedAlternativeReturnPercent: number;
}

export function resolveDebtVsAlternativeUse(
  profile: ReconciledBaselineProfile,
  params: DebtVsAlternativeParams
): StrategyResolution {
  if (!profile.reconciliationComplete) {
    throw new ProfileNotReconciledError();
  }

  const debt = profile.debtInventory.find((d) => d.id === params.debtId);
  if (!debt) throw new Error(`Unknown debt: ${params.debtId}`);

  const layers: LayerReasoning[] = [
    arbitrageMathLayer(debt, params.assumedAlternativeReturnPercent),
    optionalityLayer(debt, profile),
    behavioralLayer(profile, debt),
  ];

  const overallLean = weighLayers(layers, profile);

  return {
    question: `Extra $${params.monthlyAmountAvailable}/month: pay down ${debt.label} faster, or put it toward the alternative use?`,
    layers,
    overallLean,
    plainLanguageSummary: buildPlainLanguageSummary(debt, layers, overallLean),
    disclaimer:
      "This is a lean based on the numbers, second-order value, and how this tends to land for you — not an instruction. You still decide.",
  };
}

function arbitrageMathLayer(debt: DebtLineItem, assumedAlternativeReturnPercent: number): LayerReasoning {
  const apr = debt.apr.value;
  const diff = apr - assumedAlternativeReturnPercent;
  const leansToward = diff > 1 ? "debt_paydown" : diff < -1 ? "alternative_use" : "neutral";
  return {
    layer: "arbitrage_math",
    summary: `${debt.label} costs ${apr}% APR. The alternative use is assumed to realistically return about ${assumedAlternativeReturnPercent}% after risk/taxes. On the math alone, ${
      diff > 0 ? `paying down the debt "earns" about ${diff.toFixed(1)} percentage points more` : `the alternative use edges out debt paydown by about ${Math.abs(diff).toFixed(1)} percentage points`
    }.`,
    leansToward,
  };
}

function optionalityLayer(debt: DebtLineItem, profile: ReconciledBaselineProfile): LayerReasoning {
  // High-APR revolving debt (credit cards) tends to constrain future credit
  // access and flexibility more than installment debt at a fixed rate.
  const isRevolvingHighRate = debt.apr.value >= 15;
  return {
    layer: "second_order_optionality",
    summary: isRevolvingHighRate
      ? `Paying this down also frees up credit access and flexibility that a pure rate comparison doesn't capture — carrying a high-rate revolving balance tends to narrow future options (loan terms, credit limits, approval odds).`
      : `This debt is at a fixed, moderate rate and isn't obviously constraining future credit access, so the optionality case for paying it down early is weaker than the raw rate might suggest.`,
    leansToward: isRevolvingHighRate ? "debt_paydown" : "neutral",
  };
}

function behavioralLayer(profile: ReconciledBaselineProfile, debt: DebtLineItem): LayerReasoning {
  const risk = profile.riskAndLiteracy.riskTolerance.value;
  const stressTrigger = profile.identityAndGoals.stressTrigger.value;
  const debtIsStressTrigger = stressTrigger === "debt_weight";

  if (debtIsStressTrigger) {
    return {
      layer: "behavioral_psychological",
      summary: `You've told us debt is what stresses you out most day to day. Even if the math were a close call, carrying this longer than necessary has a real psychological cost for you specifically — that's weighted in, not treated as noise.`,
      leansToward: "debt_paydown",
    };
  }

  if (risk === "conservative") {
    return {
      layer: "behavioral_psychological",
      summary: `Your calibrated risk tolerance reads conservative — putting extra money toward a guaranteed reduction in what you owe tends to sit better than an uncertain alternative return, even if the alternative pencils out slightly ahead on paper.`,
      leansToward: "debt_paydown",
    };
  }

  return {
    layer: "behavioral_psychological",
    summary: `Nothing in your stress signals or calibrated risk tolerance strongly pulls this one way — this layer stays neutral for you.`,
    leansToward: "neutral",
  };
}

function weighLayers(layers: LayerReasoning[], profile: ReconciledBaselineProfile): "debt_paydown" | "alternative_use" | "neutral" {
  const scores: Record<"debt_paydown" | "alternative_use" | "neutral", number> = {
    debt_paydown: 0,
    alternative_use: 0,
    neutral: 0,
  };
  // Behavioral layer gets extra weight deliberately — a mathematically
  // optimal answer that predictably causes distress should be weighted down.
  const weights: Record<LayerReasoning["layer"], number> = {
    arbitrage_math: 1,
    second_order_optionality: 1,
    behavioral_psychological: profile.riskAndLiteracy.riskTolerance.confidence === "low" ? 1 : 1.5,
  };

  for (const l of layers) scores[l.leansToward] += weights[l.layer];

  const [top] = Object.entries(scores).sort(([, a], [, b]) => b - a);
  return top[0] as "debt_paydown" | "alternative_use" | "neutral";
}

function buildPlainLanguageSummary(
  debt: DebtLineItem,
  layers: LayerReasoning[],
  overallLean: "debt_paydown" | "alternative_use" | "neutral"
): string {
  if (overallLean === "neutral") {
    return `This one's genuinely close for you — the math, the optionality, and how it tends to sit with you don't all point the same way. Either choice is defensible.`;
  }
  const verb = overallLean === "debt_paydown" ? `putting the extra toward ${debt.label}` : `putting the extra toward the alternative use`;
  return `Weighing the numbers, the less obvious value, and how this tends to land for you, ${verb} comes out ahead — though not by an overwhelming margin.`;
}
