import type { Request, Response, NextFunction } from "express";
import { loadProfile, saveProfile } from "../data/store.js";
import { createEmptyProfile } from "../models/profileFactory.js";
import type { ReconciledBaselineProfile } from "../models/types.js";

export interface ProfileRequest extends Request {
  profile?: ReconciledBaselineProfile;
}

/** Loads (or creates) the profile named by :userId, attaches it to req, and
 * persists it after the handler runs — every route mutates req.profile
 * in place rather than juggling load/save calls itself. */
export function withProfile(
  handler: (profile: ReconciledBaselineProfile, req: ProfileRequest, res: Response) => Promise<void> | void
) {
  return async (req: ProfileRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.params.userId;
      if (!userId) {
        res.status(400).json({ error: "userId param required" });
        return;
      }
      let profile = await loadProfile(userId);
      if (!profile) profile = createEmptyProfile(userId);
      req.profile = profile;
      await handler(profile, req, res);
      await saveProfile(profile);
    } catch (err) {
      next(err);
    }
  };
}
