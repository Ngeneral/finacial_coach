import type { CreditBureauAdapter, CreditPullResult } from "./CreditBureauAdapter.interface.js";

/**
 * Mock soft-pull: deliberately returns an illustrative range, never a
 * precise invented score, and never a hard inquiry.
 */
export class CreditBureauMockAdapter implements CreditBureauAdapter {
  async softPull(_userId: string, debtTradelineCount: number): Promise<CreditPullResult> {
    return {
      scoreRangeLabel: "670-700 (fair-good)",
      tradelineCount: Math.max(debtTradelineCount, 1),
      utilizationNote: "Overall utilization looks moderate across what's reporting.",
    };
  }
}
