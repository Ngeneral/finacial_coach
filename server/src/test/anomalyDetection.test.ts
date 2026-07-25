import { describe, it, expect } from "vitest";
import { PlaidMockAdapter } from "../adapters/plaid/PlaidMockAdapter.js";
import { detectAnomalies, getNextAnomalyToAsk } from "../reconciliation/anomalyDetection.js";
import { createEmptyProfile } from "../models/profileFactory.js";

describe("Section 4, objective 7 — anomaly detection", () => {
  it("self-resolves an explainable anomaly (tax-refund pattern) without ever asking", async () => {
    const adapter = new PlaidMockAdapter();
    const { accessToken } = await adapter.exchangePublicToken("t");
    const transactions = await adapter.getTransactions(accessToken, {
      startDate: "2000-01-01",
      endDate: "2100-01-01",
    });

    const anomalies = detectAnomalies(transactions, []);
    const taxRefund = anomalies.find((a) => a.description.includes("deposit"));
    expect(taxRefund?.status).toBe("self_resolved");
    expect(taxRefund?.selfResolutionReason).toBeDefined();
  });

  it("leaves a genuinely unexplainable one-off flagged for the user, and surfaces only one at a time", async () => {
    const adapter = new PlaidMockAdapter();
    const { accessToken } = await adapter.exchangePublicToken("t");
    const transactions = await adapter.getTransactions(accessToken, {
      startDate: "2000-01-01",
      endDate: "2100-01-01",
    });

    const anomalies = detectAnomalies(transactions, []);
    const profile = createEmptyProfile("u1");
    profile.anomalyLog = anomalies;

    const pending = anomalies.filter((a) => a.status === "pending_user_input");
    expect(pending.length).toBeGreaterThan(0);

    const next = getNextAnomalyToAsk(profile);
    expect(next).not.toBeNull();
    expect(next?.status).toBe("pending_user_input");
  });
});
