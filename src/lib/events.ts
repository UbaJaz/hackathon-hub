import data from '../../data/events.json';
import { isIsoDate, toMs, todayInSA } from './dates';

export { todayInSA };

export const KINDS = ['hackathon', 'competition', 'meetup', 'talk', 'workshop', 'open-day', 'expo', 'conference', 'community'] as const;
export type EventKind = (typeof KINDS)[number];
export const AUDIENCES = ['high-school', 'university', 'professional'] as const;
export type Audience = (typeof AUDIENCES)[number];
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
/** Weekly repeat: `start`/`end` describe the first occurrence; `time` is SAST wall time. */
export interface Repeats {
  every: 'week';
  day: Weekday;
  time?: string; // HH:MM, SAST
  until?: string; // ISO date, last day an occurrence can start
}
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
  audience?: Audience[]; // absent means ['university']
  price?: string | null; // 'free', a short text like 'R50' or 'R100-R250'; null/absent = unknown
  repeats?: Repeats;
  prize?: string;
  notes?: string;
  registration_closes?: string | null; // ISO date (YYYY-MM-DD), on or before the event's end day
  source: string;
  verified: boolean;
  dates_estimated: boolean;
}

const MODES = ['online', 'in-person', 'hybrid'];

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isDate = (v: unknown): v is string => isStr(v) && isIsoDate(v);
const isTimezone = (v: unknown): v is string => {
  if (!isStr(v)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: v });
    return true;
  } catch {
    return false;
  }
};
/** http(s) URL with a host that parses cleanly; rejects 'https:// bad url' and attribute-injection strings. */
const isWebUrl = (s: string): boolean => {
  try {
    const u = new URL(s);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname !== '';
  } catch {
    return false;
  }
};
const isStrArray =(v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

/** Returns the event, or throws an Error naming the id and the first bad field. */
export function validateEvent(raw: unknown): Event {
  const e = raw as Record<string, unknown>;
  const fail = (field: string): never => {
    throw new Error(`invalid event ${isStr(e?.id) ? e.id : '(no id)'}: bad ${field}`);
  };
  if (typeof raw !== 'object' || raw === null) return fail('object');
  for (const f of ['id', 'title', 'organiser', 'url', 'source']) if (!isStr(e[f])) fail(f);
  if (!(KINDS as readonly unknown[]).includes(e.kind)) fail('kind');
  if (!MODES.includes(e.mode as string)) fail('mode');
  if (e.country !== null && !(isStr(e.country) && /^[A-Z]{2}$/.test(e.country))) fail('country');
  for (const f of ['city', 'province', 'venue', 'prize', 'notes']) if (e[f] != null && !isStr(e[f])) fail(f);
  if (e.timezone !== undefined && !isTimezone(e.timezone)) fail('timezone');
  if (!isDate(e.start)) fail('start');
  if (!isDate(e.end)) fail('end');
  const tz = e.timezone as string | undefined;
  if (toMs(e.end as string, tz, true) < toMs(e.start as string, tz)) fail('end (before start)');
  if (e.registration_closes != null) {
    const rc = e.registration_closes;
    // date-only and not after the event's end day in SAST (same rule the sections use)
    if (!isStr(rc) || !/^\d{4}-\d{2}-\d{2}$/.test(rc) || !isIsoDate(rc)) fail('registration_closes');
    if ((rc as string) > todayInSA(new Date(toMs(e.end as string, tz, true)))) fail('registration_closes');
  }
  if (!isWebUrl(e.url as string)) fail('url');
  if (!isStrArray(e.tags)) fail('tags');
  if (e.audience !== undefined && !(Array.isArray(e.audience) && e.audience.length > 0 && e.audience.every((a) => (AUDIENCES as readonly unknown[]).includes(a)))) fail('audience');
  if (e.price != null && !(isStr(e.price) && e.price.length <= 30)) fail('price');
  if (e.repeats === null) delete e.repeats;
  if (e.repeats !== undefined) {
    const r = e.repeats as Record<string, unknown> | null;
    const ok =
      typeof r === 'object' && r !== null && r.every === 'week' && (WEEKDAYS as readonly unknown[]).includes(r.day) &&
      (r.time === undefined || (isStr(r.time) && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))) &&
      (r.until === undefined || (isStr(r.until) && /^\d{4}-\d{2}-\d{2}$/.test(r.until) && isIsoDate(r.until)));
    if (!ok || (tz && tz !== 'Africa/Johannesburg')) fail('repeats'); // day/time are SAST
  }
  if (typeof e.verified !== 'boolean') fail('verified');
  if (typeof e.dates_estimated !== 'boolean') fail('dates_estimated');
  return e as unknown as Event;
}

/** Validates (skipping bad entries with a warning), drops events that ended before today (SAST; repeating ones after `until`), sorts by start then end. */
export function parseEvents(raw: unknown[], now: Date = new Date()): Event[] {
  const today = todayInSA(now);
  const out: Event[] = [];
  for (const r of raw) {
    try {
      out.push(validateEvent(r));
    } catch (err) {
      console.warn(`skipping event: ${(err as Error).message}`);
    }
  }
  const end = (e: Event) => toMs(e.end, e.timezone, true);
  // A repeating event outlives its first dates: it stays until its `until` day has passed.
  const live = (e: Event) => (e.repeats ? (e.repeats.until ?? '9999') >= today : todayInSA(new Date(end(e))) >= today);
  return out
    .filter(live)
    .sort((a, b) => toMs(a.start, a.timezone) - toMs(b.start, b.timezone) || end(a) - end(b));
}

/** ISO date the data file was last changed by `npm run scrape`; null if absent or malformed. */
export function lastUpdated(raw: { updated?: unknown } = data): string | null {
  return isStr(raw.updated) && isIsoDate(raw.updated) ? raw.updated : null;
}

const SOURCE_NAMES: [RegExp, string][] = [
  [/devpost/i, 'Devpost'], [/mlh/i, 'MLH'], [/zindi/i, 'Zindi'], [/dev\.events/i, 'dev.events'],
  [/eventbrite/i, 'Eventbrite'], [/luma/i, 'Luma'], [/linkedin/i, 'LinkedIn posts'],
];

/** Display names of the sources that actually appear in the data (anything else is "organiser and university pages"). */
export function creditedSources(raw: { events: { source?: unknown }[] } = data): string[] {
  const names = new Set<string>();
  for (const e of raw.events) {
    const s = typeof e.source === 'string' ? e.source : '';
    if (s === 'submission' || s === 'review') continue;
    names.add(SOURCE_NAMES.find(([re]) => re.test(s))?.[1] ?? 'organiser and university pages');
  }
  return [...names].sort((a, b) => Number(a.startsWith('organiser')) - Number(b.startsWith('organiser')) || a.localeCompare(b));
}

export function loadEvents(now: Date = new Date()): Event[] {
  return parseEvents(data.events, now);
}
