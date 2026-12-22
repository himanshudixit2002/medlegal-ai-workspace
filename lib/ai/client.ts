import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// `||` so that an empty CLAUDE_MODEL also falls back.
export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-6";

export function createAnthropic(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set on the server.");
  return new Anthropic();
}

/** Turns SDK errors into messages that are safe to log and show to users. */
export function describeApiError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "Claude API rejected the API key.";
  if (error instanceof Anthropic.NotFoundError) {
    return `Claude model "${CLAUDE_MODEL}" was not found. It may be retired; check CLAUDE_MODEL.`;
  }
  if (error instanceof Anthropic.RateLimitError) return "Claude API rate limit reached. Try again shortly.";
  if (error instanceof Anthropic.APIUserAbortError || error instanceof Anthropic.APIConnectionTimeoutError) {
    return "Claude took too long to respond.";
  }
  if (error instanceof Anthropic.APIConnectionError) return "Could not reach the Claude API.";
  if (error instanceof Anthropic.APIError) {
    return `Claude API error (${error.status ?? "unknown status"}): ${error.message}`;
  }
  return "Unexpected error while calling the Claude API.";
}
