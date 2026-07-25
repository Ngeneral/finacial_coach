import { Router } from "express";
import { withProfile } from "../util/withProfile.js";
import { getQuestionSet, recordOnboardingAnswer, isOnboardingComplete } from "./onboardingService.js";
import { PLAID_LINK_DISCLOSURE } from "./questions.js";

export const onboardingRouter = Router();

onboardingRouter.get("/questions", (_req, res) => {
  res.json({ questions: getQuestionSet(), plaidLinkDisclosure: PLAID_LINK_DISCLOSURE });
});

onboardingRouter.post(
  "/users/:userId/onboarding/answers",
  withProfile((profile, req, res) => {
    const { questionId, value, otherText } = req.body;
    if (!questionId || value === undefined) {
      res.status(400).json({ error: "questionId and value are required" });
      return;
    }
    recordOnboardingAnswer(profile, {
      questionId,
      value,
      otherText,
      answeredAt: new Date().toISOString(),
    });
    res.json({ profile, complete: isOnboardingComplete(profile) });
  })
);

onboardingRouter.get(
  "/users/:userId/onboarding/status",
  withProfile((profile, _req, res) => {
    res.json({ answers: profile.onboardingAnswers, complete: isOnboardingComplete(profile) });
  })
);
