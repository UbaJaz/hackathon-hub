import type { Event } from './events';

export const WINDOW_END = '2026-12-31';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const fmt = (d: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: DATE_ONLY.test(d) ? 'UTC' : 'Africa/Johannesburg', ...opts }).format(
    new Date(d),
  );

/** "5 Nov 2026" for date-only values, "5 Nov 2026, 09:00 SAST" for datetimes (shown in SAST). */
export function formatDate(d: string): string {
  const day = fmt(d, { day: 'numeric', month: 'short', year: 'numeric' });
  return DATE_ONLY.test(d) ? day : `${day}, ${fmt(d, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} SAST`;
}

export function formatRange(e: Pick<Event, 'start' | 'end'>): string {
  const [s, t] = [formatDate(e.start), formatDate(e.end)];
  return s === t ? s : `${s} – ${t}`;
}

export interface Filters {
  query: string;
  tag: string;
  kind: string; // '' = all
}

export const NO_FILTERS: Filters = { query: '', tag: '', kind: '' };

/** Case-insensitive match on title, organiser, location and tags, plus tag/kind filters. */
export function filterEvents(events: Event[], f: Filters): Event[] {
  const q = f.query.trim().toLowerCase();
  return events.filter((e) => {
    if (f.kind && e.kind !== f.kind) return false;
    if (f.tag && !e.tags.includes(f.tag)) return false;
    if (!q) return true;
    return [e.title, e.organiser, e.city, e.province, e.venue, ...e.tags].some((s) => s?.toLowerCase().includes(q));
  });
}

/** Splits into running-today vs starting later, dropping anything that starts after the window end. */
export function splitSections(events: Event[], today: string): { now: Event[]; upcoming: Event[] } {
  const inWindow = events.filter((e) => e.start.slice(0, 10) <= WINDOW_END);
  return {
    now: inWindow.filter((e) => e.start.slice(0, 10) <= today),
    upcoming: inWindow.filter((e) => e.start.slice(0, 10) > today),
  };
}

export const allTags = (events: Event[]): string[] => [...new Set(events.flatMap((e) => e.tags))].sort();
