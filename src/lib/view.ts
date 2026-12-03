import { SA_TZ, todayInSA, toMs } from './dates';
import type { Event } from './events';

/** The same calendar day one year after `today` (inclusive); 29 Feb clamps to 28 Feb. */
export function windowEnd(today: string): string {
  const [y, m, d] = today.split('-');
  return `${Number(y) + 1}-${m}-${m === '02' && d === '29' ? '28' : d}`;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const fmt = (ms: number, tz: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts }).format(new Date(ms));

/**
 * "5 Nov 2026" for date-only values, "5 Nov 2026, 09:00 SAST" for datetimes.
 * Offset-less datetimes are wall time in `tz` (SAST if absent); output is always SAST.
 */
export function formatDate(d: string, tz?: string): string {
  if (DATE_ONLY.test(d)) return fmt(Date.parse(d), 'UTC', { day: 'numeric', month: 'short', year: 'numeric' });
  const ms = toMs(d, tz);
  const day = fmt(ms, SA_TZ, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${day}, ${fmt(ms, SA_TZ, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} SAST`;
}

export function formatRange(e: Pick<Event, 'start' | 'end' | 'timezone'>): string {
  const [s, t] = [formatDate(e.start, e.timezone), formatDate(e.end, e.timezone)];
  return s === t ? s : `${s} – ${t}`;
}

/** Where the event is: venue, city, province, else "South Africa" (ZA) or "Worldwide". */
export function locationText(e: Event): string {
  return [e.venue, e.city, e.province].filter(Boolean).join(', ') || (e.country === 'ZA' ? 'South Africa' : 'Worldwide');
}

export interface Filters {
  query: string;
  tag: string;
  kind: string; // '' = all
  audience?: string; // '' or absent = all
  freeOnly?: boolean;
}

/** University students are the main audience, so that is the default filter. */
export const NO_FILTERS: Filters = { query: '', tag: '', kind: '', audience: 'university', freeOnly: false };

export const audienceOf = (e: Event) => e.audience ?? ['university'];
export const isFree = (e: Event) => e.price?.trim().toLowerCase() === 'free';

/** 'Free', or the price text; null when the price is unknown. */
export const priceLabel = (e: Event): string | null => (e.price ? (isFree(e) ? 'Free' : e.price) : null);

/** Case-insensitive match on title, organiser, location, kind, audience, price and tags, plus the kind/tag/audience/free filters. */
export function filterEvents(events: Event[], f: Filters): Event[] {
  const q = f.query.trim().toLowerCase();
  return events.filter((e) => {
    if (f.kind && e.kind !== f.kind) return false;
    if (f.tag && !e.tags.includes(f.tag)) return false;
    if (f.audience && !audienceOf(e).includes(f.audience as never)) return false;
    if (f.freeOnly && !isFree(e)) return false;
    if (!q) return true;
    return [e.title, e.organiser, locationText(e), e.kind, ...audienceOf(e), ...audienceOf(e).map((a) => a.replace('-', ' ')), e.price ?? '', ...e.tags].some((s) => s.toLowerCase().includes(q));
  });
}

const zaFirst = (events: Event[]) =>
  [...events.filter((e) => e.country === 'ZA'), ...events.filter((e) => e.country !== 'ZA')];

/**
 * Splits into running-today vs starting later (by SAST date), dropping anything that starts after the
 * window end or ended before today. South African events come first; "now" is ordered by end, closing soonest first.
 */
export function splitSections(events: Event[], today: string): { now: Event[]; upcoming: Event[] } {
  // Date-only values are placed by the dates the card shows; datetimes by their SAST day.
  const day = (v: string, e: Event, isEnd: boolean) =>
    DATE_ONLY.test(v) ? v : todayInSA(new Date(toMs(v, e.timezone, isEnd)));
  const startDay = (e: Event) => day(e.start, e, false);
  const end = windowEnd(today);
  const inWindow = events.filter((e) => startDay(e) <= end &&day(e.end, e, true) >= today);
  const byEnd = (a: Event, b: Event) => toMs(a.end, a.timezone, true) - toMs(b.end, b.timezone, true);
  return {
    now: zaFirst(inWindow.filter((e) => startDay(e) <= today).sort(byEnd)),
    upcoming: zaFirst(inWindow.filter((e) => startDay(e) > today)),
  };
}

export const allTags = (events: Event[]): string[] => [...new Set(events.flatMap((e) => e.tags))].sort();
