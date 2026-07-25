import { Router } from "express";
import { nanoid } from "nanoid";
import { withProfile } from "../util/withProfile.js";
import { getPlaidAdapter } from "./plaid/index.js";
import { runReconciliationPipeline } from "../reconciliation/profile.js";
import type { AccountKind } from "../models/types.js";

export const accountsRouter = Router();

accountsRouter.post(
  "/users/:userId/plaid/link-token",
  withProfile(async (_profile, req, res) => {
    const adapter = getPlaidAdapter();
    const { linkToken } = await adapter.createLinkToken(req.params.userId);
    res.json({ linkToken });
  })
);

/**
 * Exchanges a public token, pulls account metadata, and records the link.
 * `linkTrigger` distinguishes onboarding's first connection from later
 * contextually-triggered expansion asks (Section 3) for transparency.
 */
accountsRouter.post(
  "/users/:userId/plaid/exchange",
  withProfile(async (profile, req, res) => {
    const { publicToken, linkTrigger } = req.body as {
      publicToken: string;
      linkTrigger?: "onboarding" | "contextual_prompt" | "user_initiated";
    };
    const adapter = getPlaidAdapter();
    const { accessToken, itemId } = await adapter.exchangePublicToken(publicToken ?? "mock-public-token");
    const accounts = await adapter.getAccounts(accessToken);

    for (const acc of accounts) {
      const already = profile.linkedAccounts.find((a) => a.plaidAccountId === acc.accountId);
      if (already) continue;
      profile.linkedAccounts.push({
        id: nanoid(10),
        plaidAccountId: acc.accountId,
        plaidItemId: itemId,
        institutionName: "Linked Institution",
        kind: mapAccountKind(acc.type, acc.subtype),
        mask: acc.mask,
        linkedAt: new Date().toISOString(),
        linkTrigger: linkTrigger ?? "onboarding",
      });
    }

    const { spendingMap } = await runReconciliationPipeline(profile, adapter);
    res.json({ profile, spendingMap });
  })
);

accountsRouter.get(
  "/users/:userId/accounts",
  withProfile((profile, _req, res) => {
    res.json({ accounts: profile.linkedAccounts });
  })
);

function mapAccountKind(type: string, subtype: string): AccountKind {
  if (type === "credit") return "credit_card";
  if (type === "loan") return "loan";
  if (type === "investment") return "investment";
  if (subtype === "savings") return "savings";
  return "checking";
}
