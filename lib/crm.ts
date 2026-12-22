import { createHash, createHmac } from "node:crypto";
import type { CaseRow } from "./types";

const TIMEOUT_MS = 10_000;

export interface CrmPayload {
  idempotency_key: string;
  case_code: string;
  claimant_alias: string;
  specialty: string;
  urgency: string;
  contact_email: string;
  summary: string;
}

export function buildCrmPayload(
  kase: Pick<CaseRow, "case_code" | "claimant_alias" | "specialty" | "urgency" | "contact_email">,
  summary: string,
): CrmPayload {
  const fields = {
    case_code: kase.case_code,
    claimant_alias: kase.claimant_alias,
    specialty: kase.specialty,
    urgency: kase.urgency,
    contact_email: kase.contact_email,
    summary,
  };
  // Derived from the content: resending the same record reuses the key, and an
  // edited summary gets a new one.
  const idempotency_key = createHash("sha256").update(JSON.stringify(fields)).digest("hex");
  return { idempotency_key, ...fields };
}

export type CrmResult = { ok: true } | { ok: false; status: 502 | 504; error: string };

/** Lets the receiver check that a request came from this app and wasn't changed. */
export const signBody = (body: string, secret: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

export async function sendToCrm(url: string, payload: CrmPayload, secret?: string): Promise<CrmResult> {
  const body = JSON.stringify(payload);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(secret ? { "X-MedLegal-Signature": signBody(body, secret) } : null),
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return { ok: true };
    return { ok: false, status: 502, error: `The CRM webhook returned HTTP ${response.status}.` };
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return {
        ok: false,
        status: 504,
        error: `The CRM webhook did not respond within ${TIMEOUT_MS / 1000} seconds. It may still have received the case; retrying sends the same idempotency key.`,
      };
    }
    console.error("CRM webhook failed", error);
    return { ok: false, status: 502, error: "Could not reach the CRM webhook." };
  }
}
