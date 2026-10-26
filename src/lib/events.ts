import data from '../../data/events.json';

export type EventKind = 'hackathon' | 'competition';
export type EventMode = 'online' | 'in-person' | 'hybrid';

export interface Event {
  id: string;
  title: string;
  organiser: string;
  kind: EventKind;
  mode: EventMode;
  country: string | null; // ISO code; null = worldwide/unspecified
  province?: string | null;
  city?: string | null;
  venue?: string;
  start: string; // ISO date or datetime
  end: string;
  timezone?: string; // IANA zone the times refer to
  url: string;
  tags: string[];
  audience?: string[];
  prize?: string;
  notes?: string;
  source: string;
  verified: boolean;
  dates_estimated: boolean;
}

const KINDS = ['hackathon', 'competition'];
const MODES = ['online', 'in-person', 'hybrid'];

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isDate = (v: unknown): v is string => isStr(v) && !Number.isNaN(Date.parse(v));
const isStrArray = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

/** Returns the event, or throws an Error naming the id and the first bad field. */
export function validateEvent(raw: unknown): Event {
  const e = raw as Record<string, unknown>;
  const fail = (field: string): never => {
    throw new Error(`invalid event ${isStr(e?.id) ? e.id : '(no id)'}: bad ${field}`);
  };
  if (typeof raw !== 'object' || raw === null) return fail('object');
  for (const f of ['id', 'title', 'organiser', 'url', 'source']) if (!isStr(e[f])) fail(f);
  if (!KINDS.includes(e.kind as string)) fail('kind');
  if (!MODES.includes(e.mode as string)) fail('mode');
  if (e.country !== null && !isStr(e.country)) fail('country');
  if (!isDate(e.start)) fail('start');
  if (!isDate(e.end)) fail('end');
  if (Date.parse(e.end as string) < Date.parse(e.start as string)) fail('end (before start)');
  if (!/^https?:\/\//.test(e.url as string)) fail('url');
  if (!isStrArray(e.tags)) fail('tags');
  if (e.audience !== undefined && !isStrArray(e.audience)) fail('audience');
  if (typeof e.verified !== 'boolean') fail('verified');
  if (typeof e.dates_estimated !== 'boolean') fail('dates_estimated');
  return e as unknown as Event;
}

/** Today's date (YYYY-MM-DD) in South Africa. */
export function todayInSA(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' });
}

/** Validates, drops events that ended before today (SAST), sorts by start then end. */
export function parseEvents(raw: unknown[], now: Date = new Date()): Event[] {
  const today = todayInSA(now);
  return raw
    .map(validateEvent)
    .filter((e) => e.end.slice(0, 10) >= today)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || Date.parse(a.end) - Date.parse(b.end));
}

export function loadEvents(now: Date = new Date()): Event[] {
  return parseEvents(data.events, now);
}
