import type { ClaimSource } from "@/lib/find-quote";
import type { CaseDocument } from "@/lib/types";

/** Shared by client components and the server-rendered report. */
export function sourceLabel(source: Pick<ClaimSource, "document_id" | "page">, documents: CaseDocument[]): string {
  const document = documents.find((item) => item.id === source.document_id);
  if (!document) return "No matching document";
  return document.pages.length > 1 ? `${document.title}, page ${source.page}` : document.title;
}
