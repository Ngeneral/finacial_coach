/**
 * The rail-agnostic execution contract referenced throughout Section 6.
 *
 * Every autonomous action the agent ever takes — regardless of tier —
 * ultimately calls `ExecutionRail.execute()`. The permission/tier logic in
 * this module never imports a bank-specific type; it only knows about
 * ExecutionRequest/ExecutionResult and an actionCategory string. That's what
 * lets a future brokerage or crypto rail (e.g. a trade execution API or an
 * XRPL payment rail) register as a new ExecutionRail implementation and new
 * action-categories, and plug into the exact same tier/boundary/notice
 * machinery — no changes to tiers.ts, boundaries.ts, or trustDynamics.ts.
 */

export interface ExecutionRequest {
  actionCategory: string;
  amountCents: number;
  currency: "USD";
  fromAccountId: string;
  toAccountId?: string;
  toGoalId?: string;
  memo: string;
}

export type ExecutionStatus = "pending" | "settled" | "failed" | "reversed";

export interface ExecutionResult {
  externalId: string;
  status: ExecutionStatus;
  settledAt?: string;
}

export interface ExecutionRail {
  /** Stable identifier for this rail, e.g. "unit_bank_transfer". Future
   * rails: "brokerage_trade", "xrpl_payment" — never hardcoded elsewhere. */
  railId: string;
  execute(request: ExecutionRequest): Promise<ExecutionResult>;
  reverse(externalId: string): Promise<ExecutionResult>;
}
