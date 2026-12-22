import "server-only";
import { HttpError } from "./api";
import { MAX_UPLOAD_BYTES } from "./limits";

export type FileType = "application/pdf" | "image/png" | "image/jpeg" | "image/webp" | "text/plain";

/** Reads the uploaded file and works out its type from its contents, not its name. */
export async function readUpload(request: Request): Promise<{ bytes: Uint8Array; type: FileType | null; name: string }> {
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose a file to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "Files must be 4 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { bytes, type: detectType(bytes, file.name), name: file.name };
}

function detectType(bytes: Uint8Array, name: string): FileType | null {
  const start = Buffer.from(bytes.subarray(0, 12)).toString("latin1");
  if (start.startsWith("%PDF-")) return "application/pdf";
  if (start.startsWith("\x89PNG")) return "image/png";
  if (start.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (start.startsWith("RIFF") && start.slice(8, 12) === "WEBP") return "image/webp";
  return name.toLowerCase().endsWith(".txt") ? "text/plain" : null;
}
