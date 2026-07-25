import { Router } from "express";
import { withProfile } from "../util/withProfile.js";
import { getPlaidAdapter } from "../adapters/plaid/index.js";
import { runReconciliationPipeline, buildSimplifiedProfileView } from "./profile.js";
import { getNextFindingToDeliver, markFindingDelivered, recordFindingResponse } from "./disclosurePacing.js";
import { getNextAnomalyToAsk, buildNeutralAnomalyPrompt, resolveAnomalyWithUserExplanation } from "./anomalyDetection.js";
import { buildDebtFactsPresentation } from "./debtStrategy.js";
import { buildFirstInsight } from "./firstInsight.js";
import { buildSpendingMap } from "./spendingMap.js";
import { recordFirstCheckpoint } from "./permissionCheckpoint.js";
import { ACTION_CATEGORY_REGISTRY } from "../autonomy/tiers.js";

export const reconciliationRouter = Router();

reconciliationRouter.post(
  "/users/:userId/reconciliation/run",
  withProfile(async (profile, _req, res) => {
    const result = await runReconciliationPipeline(profile, getPlaidAdapter());
    res.json(result);
  })
);

reconciliationRouter.get(
  "/users/:userId/profile/summary",
  withProfile((profile, _req, res) => {
    res.json(buildSimplifiedProfileView(profile));
  })
);

reconciliationRouter.get(
  "/users/:userId/profile/full",
  withProfile((profile, _req, res) => {
    res.json(profile);
  })
);

reconciliationRouter.get(
  "/users/:userId/reconciliation/next-finding",
  withProfile((profile, _req, res) => {
    res.json({ finding: getNextFindingToDeliver(profile) });
  })
);

reconciliationRouter.post(
  "/users/:userId/reconciliation/finding/:findingId/deliver",
  withProfile((profile, req, res) => {
    const finding = markFindingDelivered(profile, req.params.findingId);
    if (!finding) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json({ finding });
  })
);

reconciliationRouter.post(
  "/users/:userId/reconciliation/finding/:findingId/respond",
  withProfile((profile, req, res) => {
    const finding = recordFindingResponse(profile, req.params.findingId, req.body.response);
    if (!finding) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json({ finding });
  })
);

reconciliationRouter.get(
  "/users/:userId/reconciliation/next-anomaly",
  withProfile((profile, _req, res) => {
    const anomaly = getNextAnomalyToAsk(profile);
    res.json({ anomaly, prompt: anomaly ? buildNeutralAnomalyPrompt(anomaly) : null });
  })
);

reconciliationRouter.post(
  "/users/:userId/reconciliation/anomaly/:anomalyId/respond",
  withProfile((profile, req, res) => {
    const { explanation, isOngoingPattern } = req.body;
    const anomaly = resolveAnomalyWithUserExplanation(profile, req.params.anomalyId, explanation, !!isOngoingPattern);
    if (!anomaly) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json({ anomaly });
  })
);

reconciliationRouter.get(
  "/users/:userId/reconciliation/debt-facts",
  withProfile((profile, _req, res) => {
    res.json(buildDebtFactsPresentation(profile, profile.debtInventory));
  })
);

reconciliationRouter.get(
  "/users/:userId/reconciliation/first-insight",
  withProfile((profile, _req, res) => {
    const spendingMap = buildSpendingMap([], profile.identityAndGoals.protectedSpending.value);
    spendingMap.tags = profile.spendingMap;
    res.json(buildFirstInsight(profile, spendingMap, profile.cashFlow));
  })
);

reconciliationRouter.post(
  "/users/:userId/reconciliation/first-checkpoint",
  withProfile((profile, req, res) => {
    const { actionCategory, outcome, declineReason, declineReasonText } = req.body;
    const def = ACTION_CATEGORY_REGISTRY[actionCategory];
    if (!def) {
      res.status(400).json({ error: "unknown action category" });
      return;
    }
    const offer = {
      actionCategory,
      title: def.description,
      description: def.description,
      reasoning: def.description,
      tier: 1 as const,
      reversible: true as const,
    };
    const entry = recordFirstCheckpoint(profile, offer, outcome, declineReason, declineReasonText);
    res.json({ entry });
  })
);
