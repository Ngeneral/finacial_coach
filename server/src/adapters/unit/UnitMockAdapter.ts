import { nanoid } from "nanoid";
import type { ExecutionRail, ExecutionRequest, ExecutionResult } from "../../autonomy/executionRail.js";

/**
 * Mock implementation of the bank-transfer execution rail, standing in for
 * Unit (or an equivalent BaaS provider). No live money movement happens
 * here — every action is a real code path exercised end-to-end for the MVP
 * demo, with an in-memory ledger so reversals and status checks work.
 */
export class UnitMockAdapter implements ExecutionRail {
  railId = "unit_bank_transfer";
  private ledger = new Map<string, ExecutionResult>();

  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    const externalId = `unit-${nanoid(10)}`;
    const result: ExecutionResult = {
      externalId,
      status: "settled",
      settledAt: new Date().toISOString(),
    };
    this.ledger.set(externalId, result);
    return result;
  }

  async reverse(externalId: string): Promise<ExecutionResult> {
    const existing = this.ledger.get(externalId);
    if (!existing) {
      return { externalId, status: "failed" };
    }
    const reversed: ExecutionResult = { ...existing, status: "reversed" };
    this.ledger.set(externalId, reversed);
    return reversed;
  }
}
