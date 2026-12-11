import { Router } from "express";
import { nanoid } from "nanoid";
import { withProfile } from "../util/withProfile.js";
import { getPlaidAdapter } from "./plaid/index.js";
import { runReconciliationPipeline } from "../reconciliation/profile.js";
import {
  getNextExpansionPromptToShow,
  markExpansionPromptDelivered,
  dismissExpansionPrompt,
  resolveExpansionPromptsForKind,
} from "../reconciliation/accountExpansion.js";
import type { AccountKind } from "../models/types.js";

export const accountsRouter = Router();

const ALL_KINDS: AccountKind[] = ["checking", "savings", "credit_card", "loan", "investment"];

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
 *
 * Section 3: onboarding starts with a single primary checking/savings
 * connection — never a blanket "link everything" screen — so unless the
 * caller explicitly asks for more (`accountKinds`), an `onboarding`-trigger
 * exchange only links checking/savings even if the underlying Plaid Item
 * happens to carry other accounts too. A `contextual_prompt`-trigger
 * exchange is expected to pass the specific kind the prompt was about.
 */
accountsRouter.post(
  "/users/:userId/plaid/exchange",
  withProfile(async (profile, req, res) => {
    const { publicToken, linkTrigger, accountKinds, expansionPromptId } = req.body as {
      publicToken: string;
      linkTrigger?: "onboarding" | "contextual_prompt" | "user_initiated";
      accountKinds?: AccountKind[];
      expansionPromptId?: string;
    };
    const trigger = linkTrigger ?? "onboarding";
    const allowedKinds: AccountKind[] = accountKinds ?? (trigger === "onboarding" ? ["checking", "savings"] : ALL_KINDS);

    const adapter = getPlaidAdapter();
    const { accessToken, itemId } = await adapter.exchangePublicToken(publicToken ?? "mock-public-token");
    const accounts = await adapter.getAccounts(accessToken);

    const newlyLinkedKinds = new Set<AccountKind>();
    for (const acc of accounts) {
      const kind = mapAccountKind(acc.type, acc.subtype);
      if (!allowedKinds.includes(kind)) continue;
      const already = profile.linkedAccounts.find((a) => a.plaidAccountId === acc.accountId);
      if (already) continue;
      profile.linkedAccounts.push({
        id: nanoid(10),
        plaidAccountId: acc.accountId,
        plaidItemId: itemId,
        institutionName: "Linked Institution",
        kind,
        mask: acc.mask,
        linkedAt: new Date().toISOString(),
        linkTrigger: trigger,
      });
      newlyLinkedKinds.add(kind);
    }

    // Resolve whichever expansion prompt this link was answering — the
    // explicit id if the client sent one, otherwise any pending prompt for
    // a kind that just got linked (covers a user linking proactively from
    // the accounts screen rather than tapping a specific prompt).
    if (expansionPromptId) {
      const prompt = profile.accountExpansionPrompts.find((p) => p.id === expansionPromptId);
      if (prompt) {
        prompt.status = "linked";
        prompt.resolvedAt = new Date().toISOString();
      }
    }
    for (const kind of newlyLinkedKinds) {
      if (kind === "credit_card" || kind === "loan") resolveExpansionPromptsForKind(profile, kind);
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

/**
 * Section 3's contextual expansion prompts — surfaced one at a time, same
 * pacing philosophy as reconciliation findings.
 */
accountsRouter.get(
  "/users/:userId/accounts/expansion-prompts/next",
  withProfile((profile, _req, res) => {
    res.json({ prompt: getNextExpansionPromptToShow(profile) });
  })
);

accountsRouter.post(
  "/users/:userId/accounts/expansion-prompts/:promptId/deliver",
  withProfile((profile, req, res) => {
    const prompt = markExpansionPromptDelivered(profile, req.params.promptId);
    if (!prompt) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json({ prompt });
  })
);

accountsRouter.post(
  "/users/:userId/accounts/expansion-prompts/:promptId/dismiss",
  withProfile((profile, req, res) => {
    const prompt = dismissExpansionPrompt(profile, req.params.promptId);
    if (!prompt) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json({ prompt });
  })
);

function mapAccountKind(type: string, subtype: string): AccountKind {
  if (type === "credit") return "credit_card";
  if (type === "loan") return "loan";
  if (type === "investment") return "investment";
  if (subtype === "savings") return "savings";
  return "checking";
}
