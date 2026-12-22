import { z } from "zod";
import { MAX_DOCUMENTS, MAX_PAGES } from "./limits";
import { DOCUMENT_KINDS, type DocumentKind } from "./types";

export const DocumentDetailsSchema = z.object({
  title: z.string().trim().min(1, "Each document needs a title").max(200),
  kind: z.enum(Object.keys(DOCUMENT_KINDS) as [DocumentKind, ...DocumentKind[]]),
  date: z.iso.date().nullable().default(null),
  provider: z.string().trim().max(200).nullable().default(null),
});

/** Documents as sent by the browser. Size and content limits are checked in the database. */
export const DocumentsSchema = z
  .array(
    DocumentDetailsSchema.extend({
      origin: z.enum(["upload", "paste", "transcription", "sample"]).default("upload"),
      // Postgres text can't store NUL characters, which some PDFs contain.
      pages: z.array(z.string().transform((page) => page.replaceAll("\0", ""))).min(1).max(MAX_PAGES),
    }),
  )
  .min(1, "Add at least one document")
  .max(MAX_DOCUMENTS);
