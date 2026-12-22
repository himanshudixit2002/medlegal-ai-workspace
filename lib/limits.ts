/** These match the checks in private.insert_documents() in supabase/schema.sql. */
export const MAX_CASE_CHARS = 200_000;
export const MAX_DOCUMENTS = 20;
export const MAX_PAGES = 300;
/** Vercel rejects request bodies over 4.5 MB. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_SUMMARY_CHARS = 20_000;
export const MAX_QUESTION_CHARS = 1_000;
