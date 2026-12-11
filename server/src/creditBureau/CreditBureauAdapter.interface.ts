export interface CreditPullResult {
  scoreRangeLabel: string;
  tradelineCount: number;
  utilizationNote: string;
}

/**
 * A soft pull only — never affects the user's score, never opens or closes
 * anything. Behind an interface for the same reason Plaid/Unit are: a real
 * bureau integration (or a Plaid Check / income-and-assets style product)
 * can swap in later without touching the consent flow around it.
 */
export interface CreditBureauAdapter {
  softPull(userId: string, debtTradelineCount: number): Promise<CreditPullResult>;
}
