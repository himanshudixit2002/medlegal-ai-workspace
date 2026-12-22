import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { SourceDocument } from "../find-quote";
import { CLAUDE_MODEL, createAnthropic, describeApiError } from "./client";
import { buildRepairPrompt, buildUserPrompt, SYSTEM_PROMPT } from "./prompts";
import { CaseExtractionSchema } from "./schema";
import { countTokens, type TokenMeter } from "./usage";
import type { ModelCaller } from "./validator";

// Only the schema: with the helper's parse() attached, the SDK throws on bad JSON, and we
// need the raw text for the repair prompt and the audit log.
const { type, schema } = zodOutputFormat(CaseExtractionSchema);

/** `budgetMs` covers both attempts, so a slow first one leaves less time for the retry. */
export function createClaudeCaller(
  documents: SourceDocument[],
  playbook: string | null,
  budgetMs: number,
  meter: TokenMeter,
): ModelCaller {
  const deadline = Date.now() + budgetMs;

  return async (repair) => {
    let response: Anthropic.Message;
    const client = createAnthropic();
    try {
      response = await client.messages
        .stream(
          {
            model: CLAUDE_MODEL,
            max_tokens: 32_000,
            system: SYSTEM_PROMPT,
            messages: [
              {
                role: "user",
                content: repair
                  ? buildRepairPrompt(documents, playbook, repair.previousOutput, repair.error)
                  : buildUserPrompt(documents, playbook),
              },
            ],
            output_config: { format: { type, schema } },
          },
          { signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())) },
        )
        .finalMessage();
    } catch (error) {
      console.error("Claude API call failed", error);
      throw new Error(describeApiError(error));
    }

    countTokens(meter, response.usage);
    if (response.stop_reason === "refusal") throw new Error("Claude declined to process these records.");

    const text = response.content.filter((block) => block.type === "text").at(-1)?.text ?? "";
    return { text, stopReason: response.stop_reason };
  };
}
