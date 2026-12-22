import { transcribeScan } from "@/lib/ai/transcribe";
import { withAiCall } from "@/lib/ai/usage";
import { HttpError, route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { readUpload } from "@/lib/uploads";

export const maxDuration = 300;

export const POST = route(async (request) => {
  const profile = await requireRole("staff");
  const { bytes, type } = await readUpload(request);
  if (!type || type === "text/plain") throw new HttpError(415, "Only scanned PDFs and .png, .jpg, or .webp images can be read this way.");

  const pages = await withAiCall({ kind: "transcription", userId: profile.id, caseId: null }, (meter) =>
    transcribeScan(Buffer.from(bytes), type, meter).catch((cause: unknown) => {
      throw new HttpError(502, cause instanceof Error ? cause.message : "Could not read this scan.");
    }),
  );
  if (!pages.some((page) => page.text.trim())) throw new HttpError(422, "Claude found no readable text in this file.");
  return Response.json({
    pages: pages.map((page) => page.text.replaceAll("\0", "").trim()),
    handwritten: pages.some((page) => page.handwritten),
  });
});
