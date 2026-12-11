import { Router } from "express";
import { withProfile } from "../util/withProfile.js";
import { maybeOfferCreditBureauConsent, offerCreditBureauConsent, recordCreditBureauConsentResponse } from "./creditBureauConsent.js";

export const creditBureauRouter = Router();

creditBureauRouter.get(
  "/users/:userId/credit-bureau/status",
  withProfile((profile, _req, res) => {
    maybeOfferCreditBureauConsent(profile);
    res.json({ consent: profile.creditBureauConsent });
  })
);

creditBureauRouter.post(
  "/users/:userId/credit-bureau/offer",
  withProfile((profile, _req, res) => {
    maybeOfferCreditBureauConsent(profile);
    const offer = offerCreditBureauConsent(profile);
    if (!offer) {
      res.status(409).json({ error: "Not currently eligible to be offered.", consent: profile.creditBureauConsent });
      return;
    }
    res.json({ offer, consent: profile.creditBureauConsent });
  })
);

creditBureauRouter.post(
  "/users/:userId/credit-bureau/consent",
  withProfile(async (profile, req, res) => {
    const { granted } = req.body as { granted: boolean };
    if (profile.creditBureauConsent.status !== "offered") {
      res.status(409).json({ error: "No active offer to respond to." });
      return;
    }
    await recordCreditBureauConsentResponse(profile, granted);
    res.json({ consent: profile.creditBureauConsent });
  })
);
