import { z } from "zod";
import { HttpError, idFrom, route } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { getClaims, getDocuments, getPersonNames, requireCase } from "@/lib/cases";
import { docxResponse, EXPORT_SECTIONS, reportDocx } from "@/lib/docx";

const OptionsSchema = z.object({
  sections: z
    .string()
    .transform((value) => value.split(","))
    .pipe(z.array(z.enum(EXPORT_SECTIONS)).min(1)),
  sort: z.enum(["date", "provider"]).default("date"),
  quotes: z.stringbool().default(true),
});

export const GET = route(async (request, context: RouteContext<"/api/cases/[id]/export">) => {
  await requireMember();
  const kase = await requireCase(await idFrom(context));
  const options = OptionsSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!options.success) throw new HttpError(400, z.prettifyError(options.error));
  if (!kase.structured_output) throw new HttpError(409, "Run the analysis before exporting.");

  const [claims, documents, names] = await Promise.all([getClaims(kase.current_run_id), getDocuments(kase.id), getPersonNames()]);
  const approver = kase.approved_by ? (names[kase.approved_by] ?? null) : null;
  return docxResponse(`${kase.case_code}-report.docx`, await reportDocx({ kase, claims, documents, approver, ...options.data }));
});
