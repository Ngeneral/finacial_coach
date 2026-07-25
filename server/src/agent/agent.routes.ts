import { Router } from "express";
import { withProfile } from "../util/withProfile.js";
import { runAgentTurn } from "./agentOrchestrator.js";

export const agentRouter = Router();

agentRouter.post(
  "/users/:userId/agent/chat",
  withProfile(async (profile, req, res) => {
    const { message, history } = req.body as { message: string; history?: any[] };
    if (!message) {
      res.status(400).json({ error: "message is required" });
      return;
    }
    try {
      const result = await runAgentTurn(profile, history ?? [], message);
      res.json(result);
    } catch (err: any) {
      res.status(503).json({
        error: "Agent unavailable",
        detail: err.message,
        hint: "Set ANTHROPIC_API_KEY in server/.env to enable the chat agent.",
      });
    }
  })
);
