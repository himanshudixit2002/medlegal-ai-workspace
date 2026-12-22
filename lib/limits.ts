/** Matches the raw_notes check constraint in supabase/schema.sql. */
export const MAX_NOTES_CHARS = 60_000;
/** Vercel rejects request bodies over 4.5 MB. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
