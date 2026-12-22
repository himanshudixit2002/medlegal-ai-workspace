import { extractText, getDocumentProxy } from "unpdf";
import { HttpError, route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { MAX_CASE_CHARS, MAX_PAGES, MAX_UPLOAD_BYTES } from "@/lib/limits";

/** Blank pages are kept so that page numbers match the original file. */
async function readPdf(bytes: Uint8Array): Promise<string[]> {
  try {
    const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: false });
    return text;
  } catch (error) {
    console.error("PDF extraction failed", error);
    throw new HttpError(422, "Could not read this PDF. It may be damaged or password-protected.");
  }
}

/** Form feeds mark page breaks in plain text files. */
function readTxt(bytes: Uint8Array): string[] {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).split("\f");
  } catch {
    throw new HttpError(422, "This text file is not UTF-8 encoded.");
  }
}

export const POST = route(async (request) => {
  await requireRole("staff");

  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose a file to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "Files must be 4 MB or smaller.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPdf = new TextDecoder("latin1").decode(bytes.subarray(0, 5)) === "%PDF-";
  if (!isPdf && !file.name.toLowerCase().endsWith(".txt")) {
    throw new HttpError(415, "Only .txt and .pdf files are supported.");
  }

  const pages = (isPdf ? await readPdf(bytes) : readTxt(bytes)).map((page) => page.replaceAll("\0", "").trim());
  const characters = pages.reduce((total, page) => total + page.length, 0);
  if (characters === 0) {
    throw new HttpError(422, isPdf ? "No text found. Scanned PDFs need OCR first." : "This file is empty.");
  }
  if (characters > MAX_CASE_CHARS || pages.length > MAX_PAGES) {
    throw new HttpError(
      422,
      `This file is too long. The limit is ${MAX_PAGES} pages and ${MAX_CASE_CHARS.toLocaleString("en-US")} characters.`,
    );
  }
  return Response.json({ pages });
});
