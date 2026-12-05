import { SA_TZ, addDays, todayInSA, toMs, wallToUtc } from './dates';
import { WEEKDAYS, type Event } from './events';

const HOUR = 3600_000; // SAST is UTC+2 all year (no DST)
const sastIso = (ms: number) => `${new Date(ms + 2 * HOUR).toISOString().slice(0, 19)}+02:00`;

/**
 * Expands a weekly repeating event into its occurrences from `today` to `windowEnd` (inclusive, SAST days).
 * The first is on the first matching weekday on or after max(start day, today); each lasts the event's own
 * duration; it stops at `repeats.until` or the window end. Other events come back as `[event]`.
 */
export function occurrences(e: Event, today: string, windowEnd: string): Event[] {
  const r = e.repeats;
  if (!r) return [e];
  const dateOnly = !e.start.includes('T');
  const startMs = toMs(e.start, e.timezone);
  const startDay = dateOnly ? e.start : todayInSA(new Date(startMs));
  const span = Math.round((Date.parse(`${dateOnly ? e.end : todayInSA(new Date(toMs(e.end, e.timezone, true)))}T00:00:00Z`) - Date.parse(`${startDay}T00:00:00Z`)) / (24 * HOUR));
  const time = r.time ?? (dateOnly ? undefined : sastIso(startMs).slice(11, 16));
  const dur = toMs(e.end, e.timezone, true) - startMs; // used for timed occurrences
  const want = WEEKDAYS.indexOf(r.day);
  // step back over the span so an occurrence that began before today and still runs is included
  let d = addDays(startDay > today ? startDay : today, -span);
  if (d < startDay) d = startDay;
  while ((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7 !== want) d = addDays(d, 1);
  const out: Event[] = [];
  for (; d <= windowEnd && d <= (r.until ?? '9999-12-31'); d = addDays(d, 7)) {
    if (!time) out.push({ ...e, start: d, end: addDays(d, span), registration_closes: null });
    else {
      const s = wallToUtc(d, time, SA_TZ);
      // a date-only series with a time runs from that time to the end of its last day
      out.push({ ...e, start: sastIso(s), end: dateOnly ? `${addDays(d, span)}T23:59:00+02:00` : sastIso(s + dur), registration_closes: null });
    }
  }
  return out;
}

/** The next occurrence of a repeating event within the window, or undefined. */
export const nextOccurrence = (e: Event, today: string, windowEnd: string): Event | undefined =>
  occurrences(e, today, windowEnd)[0];
