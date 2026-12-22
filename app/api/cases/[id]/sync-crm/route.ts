import { caseIdFrom, HttpError, route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { buildCrmPayload, sendToCrm } from "@/lib/crm";
import { createClient } from "@/lib/supabase/server";
import type { CaseRow } from "@/lib/types";

export const POST = route(async (_request, context: RouteContext<"/api/cases/[id]/sync-crm">) => {
  await requireRole("staff");
  const id = await caseIdFrom(context);

  const supabase = await createClient();
  const { data: kase, error } = await supabase
    .from("cases")
    .select("case_code, claimant_alias, contact_email, specialty, urgency, structured_output, status")
    .eq("id", id)
    .maybeSingle<CaseRow>();
  if (error) throw error;
  if (!kase) throw new HttpError(404, "Case not found.");
  if (kase.status !== "approved" || !kase.structured_output) {
    throw new HttpError(409, "Only approved cases can be sent to the CRM.");
  }

  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  if (!webhookUrl) throw new HttpError(503, "N8N_WEBHOOK_URL is not set on the server.");

  const payload = buildCrmPayload(kase, kase.structured_output.draft_summary);
  const result = await sendToCrm(webhookUrl, payload);
  if (!result.ok) throw new HttpError(result.status, result.error);
  return Response.json({ ok: true, idempotency_key: payload.idempotency_key });
});
