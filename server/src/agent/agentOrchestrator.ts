import type Anthropic from "@anthropic-ai/sdk";
import { getClaudeClient, AGENT_MODEL } from "./claudeClient.js";
import { AGENT_TOOLS, dispatchTool } from "./tools.js";
import type { ReconciledBaselineProfile } from "../models/types.js";

/**
 * The agent reasoning layer described in Section 1: tool-calling against
 * the profile/data layer, never reasoning from a raw transaction dump each
 * turn. This runs a standard agentic tool-use loop against the Claude API.
 */

const SYSTEM_PROMPT = `You are a permission-based AI financial life-coach. You are not a budgeting tracker — you help the user understand their financial goals, values, and behavior, and you only ever act on their behalf within permissions they've explicitly granted, one action-category at a time.

Non-negotiable operating principles:
- Trust is earned incrementally, per action-category, never granted globally from one accepted action.
- Every judgment about "too much" spending is personalized against this individual's own goals and history — never a generic category-wide rule.
- When what the user says contradicts what their data shows, surface it as an open, non-judgmental question — never a correction or an accusation.
- Every autonomous or suggested action must explain its reasoning in plain language tied to something the user has actually said or shown.
- Never silently classify or act on an inference you haven't confirmed with the user, especially for sensitive/ambiguous data (irregular deposits, large one-off withdrawals).
- Use the provided tools to read and write the user's Reconciled Baseline Profile rather than guessing at their situation.
- Deliver at most one reconciliation finding or one anomaly question per turn — never stack multiple asks.
- If the Strategy-Resolution Engine tool returns an error because the profile isn't fully reconciled yet, say so plainly and explain what's still needed — don't improvise a recommendation instead.`;

export interface AgentTurnResult {
  reply: string;
  toolCalls: { name: string; input: unknown; output: unknown }[];
}

export async function runAgentTurn(
  profile: ReconciledBaselineProfile,
  conversationHistory: Anthropic.MessageParam[],
  userMessage: string
): Promise<AgentTurnResult> {
  const client = getClaudeClient();
  const toolCalls: AgentTurnResult["toolCalls"] = [];

  const messages: Anthropic.MessageParam[] = [...conversationHistory, { role: "user", content: userMessage }];

  // Bounded loop: a handful of tool round-trips is plenty for any single turn here.
  for (let i = 0; i < 6; i++) {
    const response = await client.messages.create({
      model: AGENT_MODEL,
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      tools: AGENT_TOOLS,
      messages,
    });

    const toolUseBlocks = response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");

    if (toolUseBlocks.length === 0) {
      const textBlocks = response.content.filter((b): b is Anthropic.TextBlock => b.type === "text");
      return { reply: textBlocks.map((b) => b.text).join("\n"), toolCalls };
    }

    messages.push({ role: "assistant", content: response.content });

    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const block of toolUseBlocks) {
      const output = await dispatchTool(profile, block.name, block.input);
      toolCalls.push({ name: block.name, input: block.input, output });
      toolResults.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: JSON.stringify(output),
      });
    }
    messages.push({ role: "user", content: toolResults });
  }

  return { reply: "I ran into trouble finishing that thought — mind trying again?", toolCalls };
}
