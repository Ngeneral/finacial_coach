import { field, type SpendingCategoryTag } from "../models/types.js";
import type { PlaidTransaction } from "../adapters/plaid/PlaidAdapter.interface.js";
import { groupBy, mean, monthKey, slope, stddev } from "../util/stats.js";

/**
 * Objective 5 — discretionary spending map. Classifies each discretionary
 * category as protected / drift / likely-intentional-unconfirmed using
 * three sources: explicit Q4 answers, trend-signature analysis, and (later,
 * once objective 3 findings exist) confirmed-pattern matches. Nothing here
 * is final — every tag is a hypothesis until the user confirms it, which is
 * enforced by construction: the tag type has no "confirmed negotiable"
 * value reachable except through the preference-model reinforcement path.
 */

export interface SpendingMapResult {
  tags: SpendingCategoryTag[];
  /** Categories too spiky/irregular for trend classification — hand these to
   * anomaly detection (objective 7) instead of forcing a tag. */
  irregularCategories: string[];
}

const FIXED_CATEGORY_HINTS = ["Rent", "Subscription", "Fitness", "Credit Card Payment", "Loan Payment", "Insurance", "Utilities"];
const INCOME_CATEGORY_HINTS = ["Payroll", "Income", "Deposit"];

function categoryKey(t: PlaidTransaction): string {
  return t.category[t.category.length - 1] ?? "Other";
}

export function buildSpendingMap(
  transactions: PlaidTransaction[],
  protectedLabels: string[]
): SpendingMapResult {
  const discretionary = transactions.filter(
    (t) =>
      t.amount > 0 &&
      !FIXED_CATEGORY_HINTS.some((c) => t.category.includes(c)) &&
      !INCOME_CATEGORY_HINTS.some((c) => t.category.includes(c))
  );

  const byCategory = groupBy(discretionary, categoryKey);
  const tags: SpendingCategoryTag[] = [];
  const irregularCategories: string[] = [];

  for (const [category, txs] of byCategory) {
    const byMonth = groupBy(txs, (t) => monthKey(t.date));
    const monthlyTotals = [...byMonth.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v.reduce((s, t) => s + t.amount, 0));

    if (monthlyTotals.length < 2) {
      // not enough history to classify a trend yet
      tags.push(
        buildTag(category, "likely_intentional_unconfirmed", "inferred", "low", monthlyTotals, undefined)
      );
      continue;
    }

    const avg = mean(monthlyTotals);
    const sd = stddev(monthlyTotals);
    const coefficientOfVariation = avg === 0 ? 0 : sd / avg;
    const trendSlope = slope(monthlyTotals);
    const relativeSlope = avg === 0 ? 0 : trendSlope / avg;

    const isExplicitlyProtected = protectedLabels.some(
      (label) => category.toLowerCase().includes(label.toLowerCase()) || label.toLowerCase().includes(category.toLowerCase())
    );

    if (isExplicitlyProtected) {
      tags.push(buildTag(category, "protected", "stated", "high", monthlyTotals, "stable"));
      continue;
    }

    if (coefficientOfVariation > 0.6) {
      // irregular/spiky -> objective 7's territory, not a spending-map tag
      irregularCategories.push(category);
      continue;
    }

    if (relativeSlope > 0.08) {
      tags.push(buildTag(category, "drift", "inferred", monthlyTotals.length >= 4 ? "medium" : "low", monthlyTotals, "steepening"));
    } else {
      tags.push(
        buildTag(category, "likely_intentional_unconfirmed", "inferred", monthlyTotals.length >= 4 ? "medium" : "low", monthlyTotals, "stable")
      );
    }
  }

  return { tags, irregularCategories };
}

function buildTag(
  category: string,
  tag: SpendingCategoryTag["tag"]["value"],
  source: SpendingCategoryTag["tag"]["source"],
  confidence: SpendingCategoryTag["tag"]["confidence"],
  monthlyTotals: number[],
  trendSignature: SpendingCategoryTag["trendSignature"]
): SpendingCategoryTag {
  return {
    category,
    tag: field(tag, source, confidence),
    personalCeilingMonthly:
      monthlyTotals.length > 0 ? field(Math.round(Math.max(...monthlyTotals) * 1.1), "inferred", "medium") : undefined,
    trendSignature,
    reinforcementCount: 0,
    correctionCount: 0,
  };
}
