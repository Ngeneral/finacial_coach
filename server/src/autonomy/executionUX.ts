import { nanoid } from "nanoid";
import type { ActionBoundary, AutonomyTier, ReconciledBaselineProfile } from "../models/types.js";
import { getCategoryDefinition } from "./tiers.js";
import { validateAgainstBoundary } from "./boundaries.js";
import { getUnitExecutionRail } from "../adapters/unit/index.js";
import type { ExecutionRequest } from "./executionRail.js";

/**
 * Section 6 execution UX: pre-execution notice, not post-execution undo.
 * Every autonomous action gets a notice with a window the user can opt out
 * during; the window length scales with urgency. Post-execution "undo" is
 * deliberately not the primary mechanism here — it doesn't prevent fees or
 * settlement delay the way a pre-execution opt-out does.
 */

const NOTICE_WINDOW_SECONDS: Record<"time_sensitive" | "discretionary", number> = {
  time_sensitive: 2 * 3600, // a bill payment needs a shorter window
  discretionary: 24 * 3600, // a discretionary sweep with no deadline gets more room
};

export interface PendingAction {
  id: string;
  actionCategory: string;
  tier: AutonomyTier;
  amountCents: number;
  reasoning: string;
  createdAt: string;
  noticeWindowSeconds: number;
  optOutDeadline: string;
  status: "awaiting_window" | "executed" | "opted_out";
  executionRequest: ExecutionRequest;
}

export function createPendingAction(
  profile: ReconciledBaselineProfile,
  actionCategory: string,
  boundary: ActionBoundary,
  amountCents: number,
  reasoning: string,
  executionRequest: ExecutionRequest
): PendingAction {
  const def = getCategoryDefinition(actionCategory);
  const check = validateAgainstBoundary(profile, boundary, amountCents);
  if (!check.allowed) {
    throw new Error(`Action rejected by boundary: ${check.reason}`);
  }

  const windowSeconds = NOTICE_WINDOW_SECONDS[def.urgency];
  const now = new Date();
  return {
    id: nanoid(10),
    actionCategory,
    tier: 1,
    amountCents,
    reasoning,
    createdAt: now.toISOString(),
    noticeWindowSeconds: windowSeconds,
    optOutDeadline: new Date(now.getTime() + windowSeconds * 1000).toISOString(),
    status: "awaiting_window",
    executionRequest,
  };
}

export async function executeIfWindowElapsed(pending: PendingAction): Promise<PendingAction> {
  if (pending.status !== "awaiting_window") return pending;
  if (new Date() < new Date(pending.optOutDeadline)) return pending; // still inside the opt-out window

  const rail = getUnitExecutionRail();
  await rail.execute(pending.executionRequest);
  return { ...pending, status: "executed" };
}

export function optOut(pending: PendingAction, _reason?: string): PendingAction {
  return { ...pending, status: "opted_out" };
}
