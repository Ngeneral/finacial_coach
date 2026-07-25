import type { ExecutionRail } from "../../autonomy/executionRail.js";
import { UnitMockAdapter } from "./UnitMockAdapter.js";

let instance: ExecutionRail | null = null;

/**
 * Returns the active bank-transfer execution rail. A real Unit-backed
 * implementation can be dropped in behind the same ExecutionRail interface
 * (see server/.env.example for where its API keys would be configured)
 * without touching any autonomy/tier code.
 */
export function getUnitExecutionRail(): ExecutionRail {
  if (instance) return instance;
  instance = new UnitMockAdapter();
  return instance;
}
