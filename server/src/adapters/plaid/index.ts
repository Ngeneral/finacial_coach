import type { PlaidAdapter } from "./PlaidAdapter.interface.js";
import { PlaidMockAdapter } from "./PlaidMockAdapter.js";
import { PlaidSandboxAdapter } from "./PlaidSandboxAdapter.js";

export * from "./PlaidAdapter.interface.js";

let instance: PlaidAdapter | null = null;

export function getPlaidAdapter(): PlaidAdapter {
  if (instance) return instance;

  const mode = process.env.PLAID_ADAPTER ?? "mock";
  if (mode === "sandbox" && process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET) {
    instance = new PlaidSandboxAdapter(process.env.PLAID_CLIENT_ID, process.env.PLAID_SECRET, "sandbox");
  } else {
    instance = new PlaidMockAdapter();
  }
  return instance;
}
