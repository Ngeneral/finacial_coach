export interface PlaidTransaction {
  id: string;
  accountId: string;
  amount: number; // positive = money out, negative = money in (Plaid convention)
  date: string; // ISO date
  merchantName?: string;
  category: string[];
  pending: boolean;
}

export interface PlaidAccountSummary {
  accountId: string;
  name: string;
  mask: string;
  type: "depository" | "credit" | "loan" | "investment";
  subtype: string;
  currentBalance: number;
  availableBalance?: number;
}

export interface PlaidLiability {
  accountId: string;
  aprPercent: number;
  minimumPaymentAmount: number;
  lastPaymentAmount?: number;
  nextPaymentDueDate?: string;
  originationPrincipalAmount?: number; // loans only
}

export interface PlaidIdentity {
  legalName: string;
  emails: string[];
}

/**
 * Rail-agnostic on the read side too: every consumer of account data goes
 * through this interface so the sandbox implementation and the mock
 * implementation are interchangeable, and a future data source can be
 * swapped in behind the same shape.
 */
export interface PlaidAdapter {
  createLinkToken(userId: string): Promise<{ linkToken: string }>;
  exchangePublicToken(publicToken: string): Promise<{ accessToken: string; itemId: string }>;
  getAccounts(accessToken: string): Promise<PlaidAccountSummary[]>;
  getTransactions(
    accessToken: string,
    opts: { startDate: string; endDate: string }
  ): Promise<PlaidTransaction[]>;
  getLiabilities(accessToken: string): Promise<PlaidLiability[]>;
  getIdentity(accessToken: string): Promise<PlaidIdentity>;
}
