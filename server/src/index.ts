import express from "express";
import cors from "cors";
import { onboardingRouter } from "./onboarding/onboarding.routes.js";
import { accountsRouter } from "./adapters/accounts.routes.js";
import { reconciliationRouter } from "./reconciliation/reconciliation.routes.js";
import { autonomyRouter } from "./autonomy/autonomy.routes.js";
import { strategyEngineRouter } from "./strategyEngine/strategyEngine.routes.js";
import { agentRouter } from "./agent/agent.routes.js";
import { creditBureauRouter } from "./creditBureau/creditBureau.routes.js";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/api", onboardingRouter);
app.use("/api", accountsRouter);
app.use("/api", reconciliationRouter);
app.use("/api", autonomyRouter);
app.use("/api", strategyEngineRouter);
app.use("/api", agentRouter);
app.use("/api", creditBureauRouter);

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal error", detail: err?.message });
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;
app.listen(PORT, () => {
  console.log(`financial-coach-server listening on :${PORT}`);
});
