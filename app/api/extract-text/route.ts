import { extractText, getDocumentProxy } from "unpdf";
import { HttpError, route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { MAX_CASE_CHARS, MAX_PAGES } from "@/lib/limits";
import { readUpload } from "@/lib/uploads";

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
  const { bytes, type } = await readUpload(request);
  if (!type) throw new HttpError(415, "Only .txt, .pdf, .png, .jpg, and .webp files are supported.");
  if (type.startsWith("image/")) throw new HttpError(422, "This is an image, so Claude has to read it.", "needs_transcription");

  const pages = (type === "application/pdf" ? await readPdf(bytes) : readTxt(bytes)).map((page) => page.replaceAll("\0", "").trim());
  const characters = pages.reduce((total, page) => total + page.length, 0);
  if (characters === 0) {
    if (type === "text/plain") throw new HttpError(422, "This file is empty.");
    throw new HttpError(422, "This PDF is a scan with no text, so Claude has to read it.", "needs_transcription");
  }
  if (characters > MAX_CASE_CHARS || pages.length > MAX_PAGES) {
    throw new HttpError(
      422,
      `This file is too long. The limit is ${MAX_PAGES} pages and ${MAX_CASE_CHARS.toLocaleString("en-US")} characters.`,
    );
  }
  return Response.json({ pages });
});
