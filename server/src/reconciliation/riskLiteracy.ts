import { field, type ReconciledBaselineProfile } from "../models/types.js";

/**
 * Objective 8 — risk-tolerance / literacy calibration. This is an ongoing
 * background process, not a one-time onboarding step: risk tolerance
 * calibrates from behavior at real decision moments (which Tier 1+ action
 * offers create — see Section 6), and literacy calibrates from how the
 * user engages with the agent's own explanations across every interaction.
 * Both maintain a confidence-weighted running estimate; no single data
 * point is allowed to flip the model outright.
 */

type EngagementSignal = "clarifying_question" | "fluent_engagement";
type RiskDecisionSignal = "chose_cautious_option" | "chose_aggressive_option" | "reacted_negatively_to_volatility";

const LITERACY_SIGNAL_KEY = "__literacy_signals";
const RISK_SIGNAL_KEY = "__risk_signals";

/**
 * Signals are appended to the Field's `evidence` array as tagged strings
 * (rather than a separate counters table) so the full evidence trail stays
 * visible on the profile itself — consistent with every other Field<T> in
 * this system.
 */
export function recordLiteracySignal(profile: ReconciledBaselineProfile, signal: EngagementSignal): void {
  const f = profile.riskAndLiteracy.literacyLevel;
  f.evidence = f.evidence ?? [];
  f.evidence.push(`${LITERACY_SIGNAL_KEY}:${signal}:${new Date().toISOString()}`);

  const signals = f.evidence.filter((e) => e.startsWith(LITERACY_SIGNAL_KEY));
  const fluent = signals.filter((s) => s.includes("fluent_engagement")).length;
  const clarifying = signals.filter((s) => s.includes("clarifying_question")).length;
  const total = fluent + clarifying;

  if (total < 3) {
    // Not enough evidence yet to move off the low-confidence stated value.
    return;
  }

  const ratio = fluent / total;
  const newLevel = ratio > 0.66 ? "advanced" : ratio > 0.4 ? "intermediate" : "beginner";
  const newConfidence = total >= 6 ? "high" : "medium";

  if (newLevel !== f.value && f.source === "stated") {
    profile.riskAndLiteracy.statedVsObservedDivergence = `Stated confidence suggested "${f.value}" literacy, but observed engagement points to "${newLevel}".`;
  }

  profile.riskAndLiteracy.literacyLevel = {
    ...f,
    value: newLevel,
    source: "inferred",
    confidence: newConfidence,
    lastUpdated: new Date().toISOString(),
    lastReinforced: new Date().toISOString(),
  };
}

export function recordRiskDecisionSignal(profile: ReconciledBaselineProfile, signal: RiskDecisionSignal): void {
  const f = profile.riskAndLiteracy.riskTolerance;
  f.evidence = f.evidence ?? [];
  f.evidence.push(`${RISK_SIGNAL_KEY}:${signal}:${new Date().toISOString()}`);

  const signals = f.evidence.filter((e) => e.startsWith(RISK_SIGNAL_KEY));
  const cautious = signals.filter((s) => s.includes("chose_cautious_option") || s.includes("reacted_negatively_to_volatility")).length;
  const aggressive = signals.filter((s) => s.includes("chose_aggressive_option")).length;
  const total = cautious + aggressive;

  if (total < 2) return; // a single decision moment never flips the model

  const ratio = aggressive / total;
  const newValue = ratio > 0.6 ? "aggressive" : ratio < 0.3 ? "conservative" : "moderate";
  const newConfidence = total >= 4 ? "high" : "medium";

  if (newValue !== f.value && f.source === "stated") {
    profile.riskAndLiteracy.statedVsObservedDivergence = `Stated risk tolerance was "${f.value}", but real decisions under uncertainty point to "${newValue}".`;
  }

  profile.riskAndLiteracy.riskTolerance = {
    ...f,
    value: newValue,
    source: "confirmed",
    confidence: newConfidence,
    lastUpdated: new Date().toISOString(),
    lastReinforced: new Date().toISOString(),
  };
}
