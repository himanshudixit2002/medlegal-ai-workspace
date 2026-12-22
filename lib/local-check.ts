import type { ClaimCheck } from "@/components/review-workspace";
import type { Claim } from "./types";

/** The demo's in-memory version of private.guard_claim() in supabase/schema.sql. */
export function checkLocally(claim: Claim, check: ClaimCheck): { ok: true; data: Claim } | { ok: false; error: string } {
  const note = check.note?.trim() || null;
  if (check.status === "verified" && !claim.grounded && !note) {
    return { ok: false, error: "The quote was not found in the records. Add a note saying how you verified this claim." };
  }
  const corrected = check.status === "corrected";
  const cleared = check.status === "unreviewed";
  return {
    ok: true,
    data: {
      ...claim,
      text: corrected ? (check.text ?? claim.text) : claim.original.text,
      date_text: corrected ? (check.date_text ?? null) : claim.original.date_text,
      end_date_text: corrected ? (check.end_date_text ?? null) : claim.original.end_date_text,
      data:
        corrected && check.billed !== undefined
          ? { ...claim.data, billed: check.billed, paid: check.paid }
          : (claim.original.data ?? claim.data),
      status: check.status,
      note: cleared ? null : note,
      reviewed_by: cleared ? null : "you",
      reviewed_at: cleared ? null : new Date().toISOString(),
    },
  };
}
