import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { readBills, totalBills } from "../bills";
import { formatRecordRange } from "../dates";
import { isAccepted } from "../draft-check";
import { formatMoney } from "../format";
import { findGaps } from "../gaps";
import type { CaseRow, Claim, DraftKind } from "../types";
import { CLAUDE_MODEL, createAnthropic, describeApiError } from "./client";
import { DRAFT_SYSTEM_PROMPT } from "./prompts";
import { countTokens, type TokenMeter } from "./usage";

const TASKS: Record<DraftKind, string> = {
  case_memo:
    "Write an internal case memo of one to two pages. Sections: Overview, What the records show, Evidence that challenges the claim, Contradictions, Missing records, Suggested next steps.",
  examiner_letter:
    "Write a letter to an independent medical examiner. Give a neutral background, then numbered questions on diagnosis, causation, pre-existing conditions, contradictions in the records, work capacity, and further treatment. Do not suggest the answers.",
  deposition_outline:
    "Write a deposition outline for questioning the claimant. Group open questions by topic, and put the facts each question rests on beneath it. Give contradictions and gaps in treatment their own sections. Do not argue or accuse.",
  demand_letter:
    "Write a demand letter for an attorney to edit. Sections: Facts, Injuries, Treatment, Work restrictions, Medical expenses, Demand. Use the billing totals exactly as given. Write the amount demanded and the response deadline as placeholders.",
};

/** The claims as Claude sees them. Numbers match claim.position, so citations can be checked. */
export function renderClaims(claims: Claim[]): string {
  return claims
    .filter(isAccepted)
    .map((claim) => {
      const { data } = claim;
      const details = [
        claim.date_text && formatRecordRange(claim.date_text, claim.end_date_text),
        data.provider,
        data.stance && `${data.stance} the claim`,
        data.pre_existing && "existed before the incident",
        data.capacity && `work capacity: ${data.capacity}`,
        data.dose,
        data.billed !== undefined && `billed ${formatMoney(data.billed)}, paid ${formatMoney(data.paid ?? 0)}`,
        ...claim.sources.flatMap((source) => source.says ?? []).map((says, i) => `source ${i + 1} says: ${says}`),
      ].filter(Boolean);
      return `[${claim.position}] ${claim.kind.replace("_", " ")}: ${claim.text}${details.length > 0 ? ` (${details.join("; ")})` : ""}`;
    })
    .join("\n");
}

function renderFigures(kase: CaseRow, claims: Claim[]): string {
  const accepted = claims.filter(isAccepted);
  const lines = readBills(accepted).filter((line) => !line.duplicateOf);
  const totals = totalBills(lines);
  const gaps = findGaps(
    accepted
      .filter((claim) => claim.kind === "event")
      .map((claim) => ({ category: claim.data.category ?? "other", date: claim.date_text, endDate: claim.end_date_text })),
  );
  return [
    `Claimant: ${kase.claimant_alias}`,
    `Case: ${kase.case_code}`,
    `Incident date: ${kase.incident_date ?? "not known"}`,
    lines.length > 0
      ? `Billing totals, without possible duplicates: ${formatMoney(totals.billed)} billed, ${formatMoney(totals.paid)} paid, ${formatMoney(totals.outstanding)} outstanding`
      : "Billing totals: no accepted bills",
    ...gaps.map((gap) => `Treatment gap: ${gap.days} days, from ${gap.from} to ${gap.to}`),
  ].join("\n");
}

export async function writeDraft(
  kind: DraftKind,
  kase: CaseRow,
  claims: Claim[],
  instructions: string | null,
  meter: TokenMeter,
): Promise<string> {
  const client = createAnthropic();
  const content = `<claims>
${renderClaims(claims)}
</claims>

<figures>
${renderFigures(kase, claims)}
</figures>
${instructions ? `\n<team_instructions>\n${instructions}\n</team_instructions>\n` : ""}
${TASKS[kind]}`;

  let response: Anthropic.Message;
  try {
    response = await client.messages.create(
      { model: CLAUDE_MODEL, max_tokens: 12_000, system: DRAFT_SYSTEM_PROMPT, messages: [{ role: "user", content }] },
      { signal: AbortSignal.timeout(170_000) },
    );
  } catch (error) {
    console.error("Claude API call failed", error);
    throw new Error(describeApiError(error));
  }
  countTokens(meter, response.usage);
  if (response.stop_reason === "refusal") throw new Error("Claude declined to write this draft.");
  if (response.stop_reason !== "end_turn") throw new Error("Claude's draft was cut off. Try again.");
  const text = response.content.flatMap((block) => (block.type === "text" ? block.text : [])).join("").trim();
  if (!text) throw new Error("Claude returned an empty draft.");
  return text;
}
