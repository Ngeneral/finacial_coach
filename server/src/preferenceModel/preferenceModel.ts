import { nanoid } from "nanoid";
import { field, type ReconciledBaselineProfile, type SpendingCategoryTag, type SpendingTag } from "../models/types.js";

/**
 * Section 5 — the ongoing preference-modeling layer. This never
 * re-classifies from scratch; it refines the spending map objective 5
 * already produced, over time. Every threshold and tradeoff judgment
 * references the user's *own* history and *current* stated goal — there is
 * no universal dollar/percentage rule anywhere in this file.
 */

/** User explicitly confirms a tag is accurate: strengthens it, never flips it. */
export function reinforceTag(profile: ReconciledBaselineProfile, category: string): SpendingCategoryTag | null {
  const tag = profile.spendingMap.find((t) => t.category === category);
  if (!tag) return null;
  tag.reinforcementCount += 1;
  tag.tag = {
    ...tag.tag,
    source: "confirmed",
    confidence: tag.reinforcementCount >= 2 ? "high" : "medium",
    lastReinforced: new Date().toISOString(),
  };
  return tag;
}

/**
 * User corrects a tag — e.g. converts a "protected" hypothesis into an
 * active negotiation target. This is the only path that changes what a
 * category is tagged as; reinforcement never does.
 */
export function correctTag(
  profile: ReconciledBaselineProfile,
  category: string,
  newValue: SpendingTag
): SpendingCategoryTag | null {
  const tag = profile.spendingMap.find((t) => t.category === category);
  if (!tag) return null;
  tag.correctionCount += 1;
  tag.tag = field(newValue, "confirmed", "high");
  return tag;
}

/**
 * Silence/no-response is a deliberate no-op — logged nowhere as
 * reinforcement, confidence untouched. Kept as an explicit function (rather
 * than "just don't call anything") so the intent is visible at every call
 * site that might otherwise be tempted to treat a timeout as agreement.
 */
export function recordNoResponse(_profile: ReconciledBaselineProfile, _category: string): void {
  // intentionally a no-op — see doc comment above
}

/**
 * Recomputes each category's personal ceiling relative to that category's
 * own history, weighted by how the current stated goal treats discretionary
 * room. A savings/debt-focused goal tightens the ceiling; a looser goal
 * leaves more room. Called whenever the goal changes so thresholds actually
 * propagate instead of going stale.
 */
export function recalibrateThresholdsForGoal(profile: ReconciledBaselineProfile): void {
  const goal = profile.identityAndGoals.primaryGoal.value;
  const tightening = goalTighteningFactor(goal);

  for (const tag of profile.spendingMap) {
    if (!tag.personalCeilingMonthly) continue;
    tag.personalCeilingMonthly = field(
      Math.round(tag.personalCeilingMonthly.value * tightening),
      "inferred",
      tag.personalCeilingMonthly.confidence
    );
  }
}

function goalTighteningFactor(goal: string): number {
  switch (goal) {
    case "pay_down_debt":
    case "emergency_fund":
      return 0.9; // a bit less discretionary room while actively working the goal
    case "save_for_purchase":
    case "grow_investments":
      return 0.95;
    default:
      return 1;
  }
}

/**
 * Cross-category tradeoff detection: when two protected/confirmed
 * categories are both drifting upward and competing for the same
 * discretionary pool, surface the tension directly rather than evaluating
 * either category in isolation.
 */
export function detectCrossCategoryTensions(profile: ReconciledBaselineProfile): void {
  const trending = profile.spendingMap.filter(
    (t) => (t.tag.value === "protected" || t.tag.value === "drift") && t.trendSignature === "steepening"
  );

  if (trending.length < 2) return;

  for (let i = 0; i < trending.length; i++) {
    for (let j = i + 1; j < trending.length; j++) {
      const a = trending[i];
      const b = trending[j];
      const already = profile.crossCategoryTensions.find(
        (t) => t.categories.includes(a.category) && t.categories.includes(b.category)
      );
      if (already) continue;

      profile.crossCategoryTensions.push({
        id: nanoid(10),
        categories: [a.category, b.category],
        description: `Both "${a.category}" and "${b.category}" have been growing at the same time, and they're pulling from the same discretionary budget.`,
        createdAt: new Date().toISOString(),
        surfacedToUser: false,
      });
    }
  }
}
