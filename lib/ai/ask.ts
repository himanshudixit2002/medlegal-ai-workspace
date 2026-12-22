import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { withoutExcludedPages, type SourceDocument } from "../find-quote";
import { joinPages, locateCitation, type AnswerSegment } from "./answers";
import { CLAUDE_MODEL, createAnthropic, describeApiError } from "./client";
import { ASK_SYSTEM_PROMPT } from "./prompts";
import { countTokens, type TokenMeter } from "./usage";

const TIMEOUT_MS = 100_000;

/** Answers a question from the case records, with citations that point to exact pages. */
export async function askRecords(documents: SourceDocument[], question: string, meter: TokenMeter): Promise<AnswerSegment[]> {
  // The API rejects empty documents.
  const readable = withoutExcludedPages(documents).filter((document) => document.pages.some((page) => page.trim()));
  const client = createAnthropic();
  let response: Anthropic.Message;
  try {
    response = await client.messages.create(
      {
        model: CLAUDE_MODEL,
        max_tokens: 8_000,
        system: ASK_SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: [
              ...readable.map((document, index): Anthropic.DocumentBlockParam => ({
                type: "document",
                source: { type: "text", media_type: "text/plain", data: joinPages(document) },
                title: document.title,
                citations: { enabled: true },
                // Later questions about the same records reuse the cached documents.
                ...(index === readable.length - 1 ? { cache_control: { type: "ephemeral" } } : null),
              })),
              { type: "text", text: question },
            ],
          },
        ],
      },
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
  } catch (error) {
    console.error("Claude API call failed", error);
    throw new Error(describeApiError(error));
  }

  countTokens(meter, response.usage);
  if (response.stop_reason === "refusal") throw new Error("Claude declined to answer this question.");
  if (response.stop_reason !== "end_turn") throw new Error("Claude's answer was cut off. Try a narrower question.");

  const segments = response.content
    .filter((block) => block.type === "text")
    .map((block) => ({
      text: block.text,
      citations: (block.citations ?? []).flatMap((citation) => {
        const document = citation.type === "char_location" ? readable[citation.document_index] : undefined;
        return document && citation.type === "char_location"
          ? [locateCitation(document, citation.cited_text, citation.start_char_index)]
          : [];
      }),
    }));
  if (!segments.some((segment) => segment.text.trim())) throw new Error("Claude returned an empty answer.");
  return segments;
}
