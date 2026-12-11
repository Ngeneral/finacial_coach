import type { CreditBureauAdapter } from "./CreditBureauAdapter.interface.js";
import { CreditBureauMockAdapter } from "./CreditBureauMockAdapter.js";

export * from "./CreditBureauAdapter.interface.js";

let instance: CreditBureauAdapter | null = null;

export function getCreditBureauAdapter(): CreditBureauAdapter {
  if (instance) return instance;
  instance = new CreditBureauMockAdapter();
  return instance;
}
