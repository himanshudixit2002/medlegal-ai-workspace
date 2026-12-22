import type { EventCategory } from "./ai/schema";
import { fromDay, toDay } from "./dates";

export const GAP_DAYS = 30;

/** Care that shows treatment was ongoing. Evaluations for the claim itself don't count. */
const TREATMENT = new Set<EventCategory>(["visit", "imaging", "procedure", "therapy", "medication"]);
export const isTreatment = (category: EventCategory) => TREATMENT.has(category);

export interface GapEvent {
  category: EventCategory;
  date: string | null;
  endDate: string | null;
}

export interface Gap {
  from: string;
  to: string;
  days: number;
}

/**
 * Finds stretches of more than GAP_DAYS with no recorded treatment, counting from the
 * injury. Plain date arithmetic: only events with full dates are used.
 */
export function findGaps(events: GapEvent[]): Gap[] {
  const spans = events
    .filter((event) => event.category === "injury" || isTreatment(event.category))
    .flatMap((event) => {
      const start = toDay(event.date);
      return start === null ? [] : [{ start, end: Math.max(start, toDay(event.endDate) ?? start) }];
    })
    .sort((a, b) => a.start - b.start);

  const gaps: Gap[] = [];
  let coveredTo = spans[0]?.end ?? 0;
  for (const { start, end } of spans) {
    const days = start - coveredTo;
    if (days > GAP_DAYS) gaps.push({ from: fromDay(coveredTo), to: fromDay(start), days });
    coveredTo = Math.max(coveredTo, end);
  }
  return gaps;
}
