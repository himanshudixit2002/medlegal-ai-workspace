import type { CaseRow } from "./types";

/** A plain request letter. No AI: the wording is fixed and only the details change. */
export function recordRequestLetter(kase: Pick<CaseRow, "case_code" | "claimant_alias" | "incident_date">, recordName: string, recipient: string): string {
  return `To: ${recipient || "[Provider or facility]"}
Re: ${kase.claimant_alias}, reference ${kase.case_code}${kase.incident_date ? `\nDate of incident: ${kase.incident_date}` : ""}

To the records custodian:

Please send a complete copy of the following record:

    ${recordName}

Include all pages, attachments, and any amendments. If you don't have this record, please confirm that in writing and tell us who might.

A signed authorization is enclosed. Please send the record and any invoice for copying to:

    [Your name, address, and secure email]

If you can't respond within 14 days, please let us know when to expect it.

Thank you,

[Your name]`;
}
