import { z } from "zod";
import { BODY_REGIONS, EVENT_CATEGORIES, STANCES, WORK_CAPACITIES } from "@/lib/ai/schema";
import { idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { isRecordDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

const amount = z.number().min(0).max(100_000_000);

const NewClaimSchema = z.object({
  kind: z.enum(["event", "finding", "missing_record", "diagnosis", "medication", "work_status", "bill"]),
  text: z.string().trim().min(1, "Describe the claim").max(4000),
  date_text: z.string().refine(isRecordDate, "Use a real date as YYYY-MM-DD, YYYY-MM, or YYYY").nullable(),
  data: z
    .strictObject({
      category: z.enum(EVENT_CATEGORIES),
      stance: z.enum(STANCES),
      body_region: z.enum(BODY_REGIONS),
      capacity: z.enum(WORK_CAPACITIES),
      billed: amount,
      paid: amount,
    })
    .partial(),
  document_id: z.uuid(),
  page: z.number().int().positive(),
  quote: z.string().min(3, "Select more of the text").max(2000, "Select a shorter passage"),
});

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/claims">) => {
  await requireRole("reviewer");
  const id = await idFrom(context);
  const input = await parseBody(request, NewClaimSchema);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_claim", {
    p_case_id: id,
    p_kind: input.kind,
    p_text: input.text,
    p_date_text: input.date_text,
    p_data: input.data,
    p_document_id: input.document_id,
    p_page: input.page,
    p_quote: input.quote,
  });
  if (error) throwDatabaseError(error);
  return Response.json({ id: data }, { status: 201 });
});
