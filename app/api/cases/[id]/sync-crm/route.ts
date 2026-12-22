import { HttpError, idFrom, route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { requireCase } from "@/lib/cases";
import { buildCrmPayload, sendToCrm } from "@/lib/crm";
import { createAdminClient } from "@/lib/supabase/admin";

export const POST = route(async (_request, context: RouteContext<"/api/cases/[id]/sync-crm">) => {
  const profile = await requireRole("staff");
  const kase = await requireCase(await idFrom(context));
  if (kase.status !== "approved" || !kase.summary) {
    throw new HttpError(409, "Only approved cases can be sent to the CRM.");
  }

  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  if (!webhookUrl) throw new HttpError(503, "N8N_WEBHOOK_URL is not set on the server.");
  const admin = createAdminClient();

  const payload = buildCrmPayload(kase, kase.summary);
  const result = await sendToCrm(webhookUrl, payload, process.env.N8N_WEBHOOK_SECRET);
  if (!result.ok) throw new HttpError(result.status, result.error);

  // The CRM already has the case, so a logging failure must not look like a failed send.
  const { error } = await admin.rpc("mark_crm_sent", {
    p_case_id: kase.id,
    p_actor: profile.id,
    p_key: payload.idempotency_key,
  });
  if (error) console.error("Could not record the CRM send", error);
  return Response.json({ ok: true, idempotency_key: payload.idempotency_key });
});
