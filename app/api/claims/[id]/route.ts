import { z } from "zod";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { CLAIM_COLUMNS } from "@/lib/cases";
import { isRecordDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Claim } from "@/lib/types";

const recordDate = z
  .string()
  .refine((value) => value === "Undated" || isRecordDate(value), "Use a real date as YYYY-MM-DD, YYYY-MM, or YYYY")
  .nullable();
const note = z.string().max(2000).nullable().default(null);

const CheckSchema = z.discriminatedUnion("status", [
  z.object({ status: z.enum(["unreviewed", "verified", "rejected"]), note }),
  z.object({
    status: z.literal("corrected"),
    text: z.string().trim().min(1, "The claim can't be empty").max(4000),
    date_text: recordDate,
    end_date_text: recordDate,
    note,
  }),
]);

export const PATCH = route(async (request, context: RouteContext<"/api/claims/[id]">) => {
  await requireRole("reviewer");
  const id = await idFrom(context);
  const changes = await parseBody(request, CheckSchema);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("claims")
    .update(changes)
    .eq("id", id)
    .select(CLAIM_COLUMNS)
    .maybeSingle<Claim>();
  if (error) throwDatabaseError(error);
  if (!data) {
    throw new HttpError(409, "This claim can't be changed. The case may be approved, or a newer analysis replaced it.");
  }
  return Response.json(data);
});
