import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | null = null;

export function getClaudeClient(): Anthropic {
  if (client) return client;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set — see server/.env.example.");
  }
  client = new Anthropic({ apiKey });
  return client;
}

export const AGENT_MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5";
