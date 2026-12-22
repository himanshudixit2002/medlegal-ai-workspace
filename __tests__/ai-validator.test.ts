import { describe, expect, it, vi } from "vitest";
import type { CaseExtraction } from "@/lib/ai/schema";
import { simulateBadOutput } from "@/lib/ai/simulate";
import {
  decideCaseUpdate,
  extractWithRepair,
  validateReply,
  type ModelCaller,
  type ModelReply,
} from "@/lib/ai/validator";

const source = { quote: "fell from an extension ladder", document: 1, page: 1 };
const valid: CaseExtraction = {
  specialty: "Orthopedics",
  urgency: "medium",
  incident_date: "2025-03-04",
  timeline: [{ event: "Fell from ladder", category: "injury", date: "2025-03-04", end_date: null, provider: "", ...source }],
  key_findings: [{ finding: "Partial-thickness rotator cuff tear", stance: "supports", ...source }],
  contradictions: [{ issue: "Prior injury", first: { says: "None", ...source }, second: { says: "2021", ...source } }],
  missing_records: [{ record: "Operative report", why_it_matters: "Shows what was repaired", ...source }],
  diagnoses: [{ diagnosis: "Rotator cuff tear", code: "", body_region: "shoulder", pre_existing: false, ...source }],
  medications: [{ medication: "Ibuprofen", dose: "600 mg", reason: "", ...source }],
  work_status: [{ capacity: "restricted", restrictions: "No overhead work", date: "2025-03-05", end_date: null, ...source }],
  bills: [{ service: "Office visit", code: "99203", provider: "Clinic", date: "2025-03-05", billed: 210.5, paid: 0, ...source }],
  draft_summary: "The claimant reported a right shoulder injury.",
  confidence_score: 0.9,
};

const reply = (output: unknown, stopReason = "end_turn"): ModelReply => ({
  text: typeof output === "string" ? output : JSON.stringify(output),
  stopReason,
});

/** A fake model that returns, or throws, each item in turn. */
const model = (...replies: (ModelReply | Error)[]) => {
  const queue = [...replies];
  return vi.fn<ModelCaller>(async () => {
    const next = queue.shift();
    if (!next) throw new Error("Model was called more often than expected");
    if (next instanceof Error) throw next;
    return next;
  });
};

const lowConfidence = { ...valid, confidence_score: 0.6 };

describe("valid output", () => {
  it("passes Zod validation without a retry", async () => {
    const callModel = model(reply(valid));
    const outcome = await extractWithRepair(callModel);

    expect(outcome).toMatchObject({ status: "success", data: valid, confidence: 0.9, retryCount: 0, error: null });
    expect(callModel).toHaveBeenCalledTimes(1);
  });

  it("accepts a confidence score exactly at the threshold", () => {
    expect(validateReply(reply({ ...valid, confidence_score: 0.75 })).ok).toBe(true);
  });

  it.each([
    ["a missing field", { ...valid, draft_summary: undefined }],
    ["an unknown urgency", { ...valid, urgency: "critical" }],
    ["an extra field", { ...valid, diagnosis: "n/a" }],
    ["a confidence score above 1", { ...valid, confidence_score: 1.2 }],
    ["a date that doesn't exist", { ...valid, timeline: [{ ...valid.timeline[0], date: "2025-02-31" }] }],
    ["a date in the wrong format", { ...valid, timeline: [{ ...valid.timeline[0], date: "03/04/2025" }] }],
    ["a negative bill", { ...valid, bills: [{ ...valid.bills[0], billed: -5 }] }],
    ["an unknown body region", { ...valid, diagnoses: [{ ...valid.diagnoses[0], body_region: "elbow" }] }],
    ["an item without a source", { ...valid, key_findings: [{ finding: "Tear", stance: "supports" }] }],
  ])("rejects %s", (_name, output) => {
    expect(validateReply(reply(output)).ok).toBe(false);
  });

  it("rejects a response that stopped early, even if it parses", () => {
    expect(validateReply(reply(valid, "max_tokens"))).toMatchObject({
      ok: false,
      error: expect.stringContaining("max_tokens"),
    });
  });
});

describe("malformed output", () => {
  it("retries once with the exact error and reports 'repaired'", async () => {
    const callModel = model(reply('{"specialty": "Ortho'), reply(valid));
    const outcome = await extractWithRepair(callModel);

    expect(outcome).toMatchObject({ status: "repaired", data: valid, retryCount: 1 });
    expect(outcome.error).toContain("Malformed JSON");
    expect(callModel).toHaveBeenCalledTimes(2);
    expect(callModel.mock.calls[0]).toEqual([undefined]);
    expect(callModel.mock.calls[1]).toEqual([
      { previousOutput: '{"specialty": "Ortho', error: outcome.attempts[0]?.error },
    ]);
  });

  it("reports 'failed_validation' after a second failure and never tries a third time", async () => {
    const callModel = model(reply("not json"), reply({ ...valid, urgency: "critical" }));
    const outcome = await extractWithRepair(callModel);

    expect(outcome).toMatchObject({ status: "failed_validation", data: null, retryCount: 1 });
    expect(outcome.error).toContain("Attempt 1: Malformed JSON");
    expect(outcome.error).toContain("Attempt 2: Schema validation failed");
    expect(outcome.error).toContain("urgency");
    expect(callModel).toHaveBeenCalledTimes(2);
  });

  it("fails both attempts in simulate mode", async () => {
    const outcome = await extractWithRepair(simulateBadOutput);

    expect(outcome).toMatchObject({ status: "failed_validation", data: null, retryCount: 1 });
    expect(outcome.attempts).toHaveLength(2);
  });
});

describe("low confidence", () => {
  it("flags needs_human_review when the retry is still below 0.75", async () => {
    const outcome = await extractWithRepair(model(reply(lowConfidence), reply({ ...valid, confidence_score: 0.74 })));

    expect(outcome).toMatchObject({ status: "failed_validation", confidence: 0.74, retryCount: 1 });
    expect(outcome.error).toContain("below the 0.75 threshold");
    expect(decideCaseUpdate(outcome, false)?.status).toBe("needs_human_review");
  });

  it("reports 'repaired' when the retry clears the threshold", async () => {
    const outcome = await extractWithRepair(model(reply(lowConfidence), reply(valid)));

    expect(outcome.status).toBe("repaired");
    expect(decideCaseUpdate(outcome, false)?.status).toBe("ai_drafted");
  });

  it("saves the low-confidence draft only when the case has no output yet", async () => {
    const outcome = await extractWithRepair(model(reply(lowConfidence), reply("not json")));

    expect(decideCaseUpdate(outcome, false)).toMatchObject({ structured_output: lowConfidence });
    // Existing (possibly approved) output must not be touched: only the status changes.
    expect(decideCaseUpdate(outcome, true)).toEqual({ status: "needs_human_review" });
  });
});

describe("API errors", () => {
  it("leaves the case alone when Claude was never reached", async () => {
    const outcome = await extractWithRepair(model(new Error("Could not reach the Claude API.")));

    expect(outcome).toMatchObject({ status: "api_error", retryCount: 0 });
    expect(decideCaseUpdate(outcome, false)).toBeNull();
  });

  it("flags the case when the repair call errors, and logs both attempts", async () => {
    const outcome = await extractWithRepair(model(reply("not json"), new Error("Claude API request timed out.")));

    expect(outcome).toMatchObject({ status: "api_error", retryCount: 1 });
    expect(outcome.error).toContain("Malformed JSON");
    expect(outcome.error).toContain("timed out");
    expect(decideCaseUpdate(outcome, true)).toEqual({ status: "needs_human_review" });
  });
});
