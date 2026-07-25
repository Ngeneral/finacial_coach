import { Router } from "express";
import { withProfile } from "../util/withProfile.js";
import { ACTION_CATEGORY_REGISTRY, getCategoryState, isEligibleForTierUpgrade } from "./tiers.js";
import { logAutonomyAction, upgradeTier, decayInactiveTrust } from "./trustDynamics.js";
import { defaultBoundaryFor, validateAgainstBoundary } from "./boundaries.js";
import { createPendingAction, executeIfWindowElapsed, optOut } from "./executionUX.js";
import { sendPushNotification } from "../notifications/notificationService.js";

export const autonomyRouter = Router();

// In-memory pending-action store keyed by id — the notice/opt-out window
// lives for hours at most, so this doesn't need to survive a restart the
// way the profile does.
const pendingActions = new Map<string, ReturnType<typeof createPendingAction>>();

autonomyRouter.get(
  "/users/:userId/autonomy/history",
  withProfile((profile, _req, res) => {
    res.json({ history: profile.autonomyHistory, categoryStates: profile.actionCategoryStates });
  })
);

autonomyRouter.get(
  "/users/:userId/autonomy/categories",
  withProfile((_profile, _req, res) => {
    res.json({ categories: Object.values(ACTION_CATEGORY_REGISTRY) });
  })
);

autonomyRouter.post(
  "/users/:userId/autonomy/log",
  withProfile((profile, req, res) => {
    const { actionCategory, tier, trigger, reasoning, outcome, declineReason, declineReasonText } = req.body;
    const entry = logAutonomyAction(profile, { actionCategory, tier, trigger, reasoning, outcome, declineReason, declineReasonText });
    const eligible = isEligibleForTierUpgrade(profile, actionCategory);
    res.json({ entry, eligibleForTierUpgrade: eligible });
  })
);

autonomyRouter.post(
  "/users/:userId/autonomy/upgrade-tier",
  withProfile((profile, req, res) => {
    const { actionCategory, newTier, percentageOf, percentageLimit, namedGoalId } = req.body;
    const boundary = defaultBoundaryFor(profile, percentageOf, percentageLimit, namedGoalId);
    upgradeTier(profile, actionCategory, newTier, boundary);
    res.json({ state: getCategoryState(profile, actionCategory) });
  })
);

autonomyRouter.post(
  "/users/:userId/autonomy/decay-check",
  withProfile((profile, _req, res) => {
    decayInactiveTrust(profile);
    res.json({ categoryStates: profile.actionCategoryStates });
  })
);

/**
 * Creates a pre-execution notice for a Tier 2/3 standing-permission action.
 * The user gets `noticeWindowSeconds` (scaled by urgency) to opt out before
 * `execute-if-elapsed` actually moves anything.
 */
autonomyRouter.post(
  "/users/:userId/autonomy/pending-action",
  withProfile((profile, req, res) => {
    const { actionCategory, amountCents, reasoning, fromAccountId, toAccountId, toGoalId, memo } = req.body;
    const state = getCategoryState(profile, actionCategory);
    if (!state.boundary) {
      res.status(400).json({ error: "No standing boundary set for this category yet." });
      return;
    }

    try {
      const pending = createPendingAction(profile, actionCategory, state.boundary, amountCents, reasoning, {
        actionCategory,
        amountCents,
        currency: "USD",
        fromAccountId,
        toAccountId,
        toGoalId,
        memo,
      });
      pendingActions.set(pending.id, pending);
      sendPushNotification({
        userId: profile.userId,
        title: "Upcoming action — review before it happens",
        body: `${reasoning} You have until ${new Date(pending.optOutDeadline).toLocaleString()} to opt out.`,
        deepLinkPath: `/chat/action/${pending.id}`,
      });
      res.json({ pending });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  })
);

autonomyRouter.post("/pending-action/:id/opt-out", (req, res) => {
  const pending = pendingActions.get(req.params.id);
  if (!pending) return res.status(404).json({ error: "not found" });
  const updated = optOut(pending, req.body?.reason);
  pendingActions.set(updated.id, updated);
  res.json({ pending: updated });
});

autonomyRouter.post("/pending-action/:id/execute-if-elapsed", async (req, res) => {
  const pending = pendingActions.get(req.params.id);
  if (!pending) return res.status(404).json({ error: "not found" });
  const updated = await executeIfWindowElapsed(pending);
  pendingActions.set(updated.id, updated);
  res.json({ pending: updated });
});
