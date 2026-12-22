import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { buildRepairPrompt, buildUserPrompt, SYSTEM_PROMPT } from "./prompts";
import { CaseExtractionSchema } from "./schema";
import type { ModelCaller } from "./validator";

// `||` so that an empty CLAUDE_MODEL also falls back.
export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-6";

/** Turns SDK errors into messages that are safe to log and show to users. */
function describeApiError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "Claude API rejected the API key.";
  if (error instanceof Anthropic.NotFoundError) {
    return `Claude model "${CLAUDE_MODEL}" was not found. It may be retired; check CLAUDE_MODEL.`;
  }
  if (error instanceof Anthropic.RateLimitError) return "Claude API rate limit reached. Try again shortly.";
  if (error instanceof Anthropic.APIConnectionTimeoutError) return "Claude API request timed out.";
  if (error instanceof Anthropic.APIConnectionError) return "Could not reach the Claude API.";
  if (error instanceof Anthropic.APIError) {
    return `Claude API error (${error.status ?? "unknown status"}): ${error.message}`;
  }
  return "Unexpected error while calling the Claude API.";
}

export function createClaudeCaller(rawNotes: string): ModelCaller {
  return async (repair) => {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set on the server.");

    let response: Anthropic.Message;
    try {
      // Worst case: 2 attempts x 2 tries x 70s = 280s, inside the route's 300s limit.
      const client = new Anthropic({ timeout: 70_000, maxRetries: 1 });
      // create() rather than parse(): parse() throws on bad JSON, and we need the
      // raw text for the repair prompt and the audit log.
      response = await client.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: 16_000,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: repair
              ? buildRepairPrompt(rawNotes, repair.previousOutput, repair.error)
              : buildUserPrompt(rawNotes),
          },
        ],
        output_config: { format: zodOutputFormat(CaseExtractionSchema) },
      });
    } catch (error) {
      console.error("Claude API call failed", error);
      throw new Error(describeApiError(error));
    }

    if (response.stop_reason === "refusal") throw new Error("Claude declined to process these notes.");

    const text = response.content.filter((block) => block.type === "text").at(-1)?.text ?? "";
    return { text, stopReason: response.stop_reason };
  };
}
