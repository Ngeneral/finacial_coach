import { nanoid } from "nanoid";
import type {
  PlaidAccountSummary,
  PlaidAdapter,
  PlaidIdentity,
  PlaidLiability,
  PlaidTransaction,
} from "./PlaidAdapter.interface.js";

/**
 * Deterministic, realistic sample data so the reconciliation engine (and
 * the demo/dev flow) has something meaningful to reconcile against without
 * needing live Plaid sandbox credentials. Swap PLAID_ADAPTER=sandbox for
 * the real thing once keys are configured.
 */

const ACCOUNTS: PlaidAccountSummary[] = [
  { accountId: "acc_checking", name: "Everyday Checking", mask: "4821", type: "depository", subtype: "checking", currentBalance: 2416.32, availableBalance: 2416.32 },
  { accountId: "acc_savings", name: "Goal Savings", mask: "9013", type: "depository", subtype: "savings", currentBalance: 5230.5, availableBalance: 5230.5 },
  { accountId: "acc_credit", name: "Rewards Credit Card", mask: "3345", type: "credit", subtype: "credit card", currentBalance: -1240.18 },
  { accountId: "acc_loan", name: "Federal Student Loan", mask: "7710", type: "loan", subtype: "student", currentBalance: -18200 },
];

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

function generateTransactions(): PlaidTransaction[] {
  const tx: PlaidTransaction[] = [];
  const push = (partial: Omit<PlaidTransaction, "id" | "pending">) =>
    tx.push({ id: nanoid(10), pending: false, ...partial });

  // 180 days of history so trend-signature analysis (Section 4 obj 5, Section 5)
  // has enough runway to distinguish "stable" from "steepening".
  for (let daysBack = 180; daysBack >= 0; daysBack--) {
    const date = daysAgo(daysBack);
    const dayOfMonth = new Date(date).getDate();

    // Biweekly payroll
    if (daysBack % 14 === 0) {
      push({ accountId: "acc_checking", amount: -2600, date, merchantName: "Acme Corp Payroll", category: ["Payroll", "Income"] });
    }
    // Rent, 1st of month
    if (dayOfMonth === 1) {
      push({ accountId: "acc_checking", amount: 1450, date, merchantName: "Skyline Apartments", category: ["Rent"] });
    }
    // Subscriptions, stable, 3rd of month
    if (dayOfMonth === 3) {
      push({ accountId: "acc_checking", amount: 15.99, date, merchantName: "Netflix", category: ["Subscription", "Entertainment"] });
      push({ accountId: "acc_checking", amount: 11.99, date, merchantName: "Spotify", category: ["Subscription", "Entertainment"] });
    }
    // Gym, stable, 5th of month — this is also a Q4 "protected" candidate
    if (dayOfMonth === 5) {
      push({ accountId: "acc_checking", amount: 45, date, merchantName: "Iron Works Gym", category: ["Fitness"] });
    }
    // Credit card payment, 20th of month
    if (dayOfMonth === 20) {
      push({ accountId: "acc_checking", amount: 300, date, merchantName: "Rewards Credit Card Payment", category: ["Credit Card Payment"] });
      push({ accountId: "acc_credit", amount: -300, date, merchantName: "Payment Received", category: ["Credit Card Payment"] });
    }
    // Groceries, stable weekly
    if (daysBack % 7 === 2) {
      push({ accountId: "acc_checking", amount: 118 + (daysBack % 3) * 4, date, merchantName: "Green Valley Grocery", category: ["Food and Drink", "Groceries"] });
    }
    // Dining out — steadily growing over the window: drift-candidate signature.
    if (daysBack % 5 === 0) {
      const monthsIntoWindow = (180 - daysBack) / 30;
      const base = 35 + monthsIntoWindow * 9; // steepening trend
      push({ accountId: "acc_checking", amount: Math.round(base), date, merchantName: "Various Restaurants", category: ["Food and Drink", "Restaurants"] });
    }
  }

  // One-off large withdrawal — genuine anomaly, not explainable from existing
  // recurring data, deliberately left for the agent to ask about (Section 4, obj 7).
  push({ accountId: "acc_checking", amount: 1200, date: daysAgo(12), merchantName: "Wire Transfer", category: ["Transfer", "Debit"] });

  // A second irregular deposit that *is* self-resolvable — timing matches
  // this user's own prior-year pattern, so the anomaly detector should close
  // it without ever asking.
  push({ accountId: "acc_checking", amount: -1100, date: daysAgo(70), merchantName: "IRS TREAS 310 TAX REF", category: ["Transfer", "Deposit"] });

  return tx.sort((a, b) => (a.date < b.date ? -1 : 1));
}

const TRANSACTIONS = generateTransactions();

const LIABILITIES: PlaidLiability[] = [
  { accountId: "acc_credit", aprPercent: 24.99, minimumPaymentAmount: 45, lastPaymentAmount: 300, nextPaymentDueDate: daysAgo(-8) },
  { accountId: "acc_loan", aprPercent: 5.5, minimumPaymentAmount: 210, lastPaymentAmount: 210, nextPaymentDueDate: daysAgo(-15), originationPrincipalAmount: 24000 },
];

export class PlaidMockAdapter implements PlaidAdapter {
  async createLinkToken(userId: string): Promise<{ linkToken: string }> {
    return { linkToken: `mock-link-token-${userId}-${nanoid(6)}` };
  }

  async exchangePublicToken(publicToken: string): Promise<{ accessToken: string; itemId: string }> {
    return { accessToken: `mock-access-token-${nanoid(10)}`, itemId: `mock-item-${nanoid(8)}` };
  }

  async getAccounts(_accessToken: string): Promise<PlaidAccountSummary[]> {
    return ACCOUNTS;
  }

  async getTransactions(
    _accessToken: string,
    opts: { startDate: string; endDate: string }
  ): Promise<PlaidTransaction[]> {
    return TRANSACTIONS.filter((t) => t.date >= opts.startDate && t.date <= opts.endDate);
  }

  async getLiabilities(_accessToken: string): Promise<PlaidLiability[]> {
    return LIABILITIES;
  }

  async getIdentity(_accessToken: string): Promise<PlaidIdentity> {
    return { legalName: "Sample User", emails: ["sample.user@example.com"] };
  }
}
