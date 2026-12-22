import { extractText, getDocumentProxy } from "unpdf";
import { HttpError, route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { MAX_NOTES_CHARS, MAX_UPLOAD_BYTES } from "@/lib/limits";

async function readPdf(bytes: Uint8Array): Promise<string> {
  try {
    const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
    return text;
  } catch (error) {
    console.error("PDF extraction failed", error);
    throw new HttpError(422, "Could not read this PDF. It may be damaged or password-protected.");
  }
}

function readTxt(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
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

  const text = (isPdf ? await readPdf(bytes) : readTxt(bytes)).replaceAll("\0", "").trim();
  if (!text) {
    throw new HttpError(422, isPdf ? "No text found. Scanned PDFs need OCR first." : "This file is empty.");
  }
  if (text.length > MAX_NOTES_CHARS) {
    throw new HttpError(422, `This file has ${text.length.toLocaleString("en-US")} characters. The limit is ${MAX_NOTES_CHARS.toLocaleString("en-US")}.`);
  }
  return Response.json({ text });
});
