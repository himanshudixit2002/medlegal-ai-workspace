import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { CLAUDE_MODEL, createAnthropic, describeApiError } from "./client";
import { TRANSCRIBE_SYSTEM_PROMPT } from "./prompts";
import { countTokens, type TokenMeter } from "./usage";

const TranscriptSchema = z.strictObject({
  pages: z.array(z.strictObject({ text: z.string(), handwritten: z.boolean() })),
});
export type TranscriptPage = z.infer<typeof TranscriptSchema>["pages"][number];

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ScanType = (typeof IMAGE_TYPES)[number] | "application/pdf";

const { type, schema } = zodOutputFormat(TranscriptSchema);

/** Reads a scanned PDF or a photo, including handwriting. */
export async function transcribeScan(data: Buffer, mediaType: ScanType, meter: TokenMeter): Promise<TranscriptPage[]> {
  const client = createAnthropic();
  const base64 = data.toString("base64");
  const scan: Anthropic.ContentBlockParam =
    mediaType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: mediaType, data: base64 } }
      : { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } };

  let response: Anthropic.Message;
  try {
    response = await client.messages
      .stream(
        {
          model: CLAUDE_MODEL,
          max_tokens: 32_000,
          system: TRANSCRIBE_SYSTEM_PROMPT,
          messages: [{ role: "user", content: [scan, { type: "text", text: "Transcribe every page." }] }],
          output_config: { format: { type, schema } },
        },
        { signal: AbortSignal.timeout(270_000) },
      )
      .finalMessage();
  } catch (error) {
    console.error("Claude API call failed", error);
    throw new Error(describeApiError(error));
  }
  countTokens(meter, response.usage);

  if (response.stop_reason === "refusal") throw new Error("Claude declined to read this scan.");
  if (response.stop_reason === "max_tokens") throw new Error("This scan is too long to read at once. Split it into smaller files.");
  const text = response.content.filter((block) => block.type === "text").at(-1)?.text ?? "";
  try {
    return TranscriptSchema.parse(JSON.parse(text)).pages;
  } catch {
    throw new Error("Claude's transcript came back incomplete. Try again.");
  }
}
