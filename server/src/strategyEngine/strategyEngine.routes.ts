import { Router } from "express";
import { withProfile } from "../util/withProfile.js";
import { resolveDebtVsAlternativeUse, ProfileNotReconciledError } from "./strategyResolutionEngine.js";

export const strategyEngineRouter = Router();

strategyEngineRouter.post(
  "/users/:userId/strategy/debt-vs-alternative",
  withProfile((profile, req, res) => {
    try {
      const resolution = resolveDebtVsAlternativeUse(profile, req.body);
      res.json(resolution);
    } catch (err) {
      if (err instanceof ProfileNotReconciledError) {
        res.status(409).json({ error: err.message });
        return;
      }
      throw err;
    }
  })
);
