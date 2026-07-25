import { field, type CashFlowBaseline, type DebtLineItem, type IncomeSource, type RecurringObligation } from "../models/types.js";
import type { PlaidAccountSummary, PlaidLiability, PlaidTransaction } from "../adapters/plaid/PlaidAdapter.interface.js";
import { groupBy, mean, monthKey, stddev } from "../util/stats.js";

/**
 * Objective 1 — ground-truth baseline. Assembles income, fixed recurring
 * obligations, discretionary spend, debt, and savings flows directly from
 * linked-account data. This is the substrate every later objective reasons
 * against; nothing here is shown to the user directly (that's objective 2+).
 */

const FIXED_CATEGORY_HINTS = ["Rent", "Subscription", "Fitness", "Credit Card Payment", "Loan Payment", "Insurance", "Utilities"];
const INCOME_CATEGORY_HINTS = ["Payroll", "Income", "Deposit"];

function isFixedCategory(categories: string[]): boolean {
  return categories.some((c) => FIXED_CATEGORY_HINTS.includes(c));
}

function isIncomeCategory(categories: string[]): boolean {
  return categories.some((c) => INCOME_CATEGORY_HINTS.includes(c));
}

function inferCadence(dates: string[]): "weekly" | "biweekly" | "semimonthly" | "monthly" | "irregular" {
  if (dates.length < 2) return "irregular";
  const sorted = [...dates].sort();
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    gaps.push((new Date(sorted[i]).getTime() - new Date(sorted[i - 1]).getTime()) / 86400000);
  }
  const avgGap = mean(gaps);
  const gapSpread = stddev(gaps);
  if (gapSpread > avgGap * 0.5) return "irregular";
  if (avgGap <= 8) return "weekly";
  if (avgGap <= 16) return "biweekly";
  if (avgGap <= 20) return "semimonthly";
  return "monthly";
}

export function buildCashFlowBaseline(
  transactions: PlaidTransaction[],
  excludeTransferPairs = true
): CashFlowBaseline {
  const nonTransfer = excludeTransferPairs
    ? transactions.filter((t) => !t.category.includes("Credit Card Payment") || t.amount > 0)
    : transactions;

  // Income: negative-amount transactions (money in) tagged as payroll/income.
  const incomeTx = transactions.filter((t) => t.amount < 0 && isIncomeCategory(t.category));
  const byMerchant = groupBy(incomeTx, (t) => t.merchantName ?? "unknown");
  const incomeSources: IncomeSource[] = [];
  for (const [merchant, txs] of byMerchant) {
    const amounts = txs.map((t) => Math.abs(t.amount));
    incomeSources.push({
      id: `income_${merchant.toLowerCase().replace(/\s+/g, "_")}`,
      label: merchant,
      amount: field(Math.round(mean(amounts)), "confirmed", txs.length >= 3 ? "high" : "medium"),
      regularity: field(inferCadence(txs.map((t) => t.date)), "confirmed", txs.length >= 3 ? "high" : "medium"),
    });
  }

  // Fixed obligations: positive-amount (money out) recurring transactions in
  // known fixed categories.
  const fixedTx = transactions.filter((t) => t.amount > 0 && isFixedCategory(t.category));
  const byFixedMerchant = groupBy(fixedTx, (t) => t.merchantName ?? "unknown");
  const fixedObligations: RecurringObligation[] = [];
  for (const [merchant, txs] of byFixedMerchant) {
    const amounts = txs.map((t) => t.amount);
    fixedObligations.push({
      id: `fixed_${merchant.toLowerCase().replace(/\s+/g, "_")}`,
      label: merchant,
      amount: field(Math.round(mean(amounts)), "confirmed", txs.length >= 2 ? "high" : "medium"),
      cadence: field(inferCadence(txs.map((t) => t.date)), "confirmed", "medium"),
      category: txs[0].category[0] ?? "Other",
    });
  }

  // Discretionary: everything else that's an outflow and not income/fixed.
  const discretionaryTx = transactions.filter(
    (t) => t.amount > 0 && !isFixedCategory(t.category) && !isIncomeCategory(t.category)
  );
  const byMonth = groupBy(discretionaryTx, (t) => monthKey(t.date));
  const monthlyTotals = [...byMonth.values()].map((txs) => txs.reduce((s, t) => s + t.amount, 0));
  const discretionaryMonthlyTotal = field(
    Math.round(mean(monthlyTotals)),
    "confirmed",
    monthlyTotals.length >= 2 ? "high" : "medium"
  );

  const totalIncomeMonthly = estimateMonthlyTotal(incomeSources);
  const totalFixedMonthly = estimateFixedMonthlyTotal(fixedObligations);
  const netMonthlyFlow = field(
    Math.round(totalIncomeMonthly - totalFixedMonthly - discretionaryMonthlyTotal.value),
    "inferred",
    "medium"
  );

  return { incomeSources, fixedObligations, discretionaryMonthlyTotal, netMonthlyFlow };
}

function cadenceToMonthlyMultiplier(cadence: string): number {
  switch (cadence) {
    case "weekly":
      return 4.33;
    case "biweekly":
      return 2.17;
    case "semimonthly":
      return 2;
    case "monthly":
      return 1;
    default:
      return 1;
  }
}

function estimateMonthlyTotal(sources: IncomeSource[]): number {
  return sources.reduce((sum, s) => sum + s.amount.value * cadenceToMonthlyMultiplier(s.regularity.value), 0);
}

function estimateFixedMonthlyTotal(obligations: RecurringObligation[]): number {
  return obligations.reduce((sum, o) => sum + o.amount.value, 0);
}

export function buildDebtInventory(
  accounts: PlaidAccountSummary[],
  liabilities: PlaidLiability[]
): DebtLineItem[] {
  const liabByAccount = new Map(liabilities.map((l) => [l.accountId, l]));
  const debtAccounts = accounts.filter((a) => a.type === "credit" || a.type === "loan");

  return debtAccounts.map((acc) => {
    const liab = liabByAccount.get(acc.accountId);
    const balance = Math.abs(acc.currentBalance);
    const apr = liab?.aprPercent ?? 0;
    const minimum = liab?.minimumPaymentAmount ?? 0;
    const monthlyRealCost = (balance * (apr / 100)) / 12;

    return {
      id: `debt_${acc.accountId}`,
      label: acc.name,
      balance: field(Math.round(balance * 100) / 100, "confirmed", "high"),
      apr: field(apr, liab ? "confirmed" : "unverified", liab ? "high" : "low"),
      minimumPayment: field(minimum, liab ? "confirmed" : "unverified", liab ? "high" : "low"),
      currentPayment: field(liab?.lastPaymentAmount ?? minimum, "inferred", "medium"),
      termsSummary: acc.subtype,
      monthlyRealCost: field(Math.round(monthlyRealCost * 100) / 100, "inferred", liab ? "high" : "medium"),
    };
  });
}
