export interface CalendarItem {
  id: string;
  date: string;
  title: string;
  kind: "deadline" | "task" | "case" | "request";
  caseId: string;
  caseCode: string;
  done: boolean;
}

/** Whole weeks covering a month, starting on Sunday. Months count from 1. */
export function monthGrid(year: number, month: number): string[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const start = first.getTime() - first.getUTCDay() * 86_400_000;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weeks = Math.ceil((first.getUTCDay() + daysInMonth) / 7);
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => new Date(start + (week * 7 + day) * 86_400_000).toISOString().slice(0, 10)),
  );
}

export function shiftMonth(value: string, by: number): string {
  const [year, month] = value.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 + by, 1)).toISOString().slice(0, 7);
}

const escapeIcs = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Calendar lines may hold 75 bytes, so longer ones continue on the next line after a space. */
function fold(line: string): string {
  const parts: string[] = [];
  let current = "";
  for (const character of line) {
    if (Buffer.byteLength(current + character) > (parts.length === 0 ? 75 : 74)) {
      parts.push(current);
      current = "";
    }
    current += character;
  }
  return [...parts, current].join("\r\n ");
}

/** An .ics file of all-day events for Google Calendar, Outlook, or Apple Calendar. */
export function toIcs(items: CalendarItem[], origin: string, now: Date): string {
  const compact = (date: string) => date.replaceAll("-", "");
  const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MedLegal AI Workspace//EN", "CALSCALE:GREGORIAN",
    ...items.flatMap((item) => [
      "BEGIN:VEVENT", `UID:${item.id}@medlegal-ai-workspace`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(item.date)}`, `DTEND;VALUE=DATE:${compact(nextDay(item.date))}`,
      `SUMMARY:${escapeIcs(`${item.title} (${item.caseCode})`)}`, `URL:${origin}/cases/${item.caseId}`, "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
