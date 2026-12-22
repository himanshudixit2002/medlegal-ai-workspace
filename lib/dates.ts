const DAY_MS = 86_400_000;
const PATTERN = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

function parse(value: string): Date | null {
  const match = PATTERN.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2] ?? 1), Number(match[3] ?? 1)];
  const date = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC rolls 2025-02-31 over to March, so check that nothing moved.
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

/** Accepts YYYY, YYYY-MM, or YYYY-MM-DD, and only real dates. */
export const isRecordDate = (value: string) => parse(value) !== null;

/** Whole days since 1970, or null unless the value is a full, real date. */
export function toDay(value: string | null): number | null {
  if (!value || value.length !== 10) return null;
  const date = parse(value);
  return date && Math.round(date.getTime() / DAY_MS);
}

export const fromDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** Formats a date at the precision it has: "Mar 4, 2025", "Mar 2025", or "2025". */
export function formatRecordDate(value: string | null): string {
  const date = value ? parse(value) : null;
  if (!value || !date) return value || "Undated";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: value.length >= 7 ? "short" : undefined,
    day: value.length === 10 ? "numeric" : undefined,
  }).format(date);
}

export function formatRecordRange(start: string | null, end: string | null): string {
  return end && end !== start ? `${formatRecordDate(start)} to ${formatRecordDate(end)}` : formatRecordDate(start);
}
