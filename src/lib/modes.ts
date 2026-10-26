import type { Event } from './events';
import { findCity, findProvince } from './places';

const SA_TZ = 'Africa/Johannesburg';
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const SAST_OFFSET = 2 * HOUR; // South Africa has no DST
const SA_OPEN = 8; // 08:00-22:00 SAST counts as friendly
const SA_CLOSE = 22;
const WORK_START = '09:00';
const WORK_END = '17:00';
const MAX_WORKDAY_SCAN = 7; // longer date-only ranges are treated as async windows

/** Great-circle distance in km. */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

export interface NearMeOptions {
  province?: string;
  city?: string;
  radiusKm: number;
}

/**
 * In-person/hybrid SA events near a city (within radiusKm of the city, using each event's city),
 * or in a province (radius ignored), or all of them if neither is given.
 * Events whose city isn't in places.ts can't be placed, so they drop out of city searches.
 */
export function nearMe(events: Event[], opts: NearMeOptions): Event[] {
  const inSA = events.filter((e) => e.country === 'ZA' && e.mode !== 'online');
  if (opts.city) {
    const centre = findCity(opts.city);
    if (!centre) return [];
    return inSA.filter((e) => {
      const p = findCity(e.city);
      return !!p && haversineKm(centre.lat, centre.lon, p.lat, p.lon) <= opts.radiusKm;
    });
  }
  if (opts.province) {
    const want = findProvince(opts.province);
    return inSA.filter((e) => !!want && (findProvince(e.province) ?? findCity(e.city)?.province) === want);
  }
  return inSA;
}

export function onlineSouthAfrica(events: Event[]): Event[] {
  return events.filter((e) => e.mode === 'online' && e.country === 'ZA');
}

/** Offset (ms) of a zone from UTC at a given instant. */
function zoneOffsetMs(utcMs: number, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(utcMs))
      .map((x) => [x.type, Number(x.value)]),
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(utcMs / 1000) * 1000;
}

/** UTC ms of a wall-clock time ("YYYY-MM-DD", "HH:MM[:SS]") in an IANA zone. */
function wallToUtc(date: string, time: string, tz: string): number {
  const guess = Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`);
  const first = guess - zoneOffsetMs(guess, tz);
  return guess - zoneOffsetMs(first, tz);
}

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** Parses an event start/end to UTC ms. Date-only ends mean the end of that day. */
function toMs(value: string, tz: string, isEnd: boolean): number {
  if (!value.includes('T')) return wallToUtc(isEnd ? addDays(value, 1) : value, '00:00', tz);
  if (/(Z|[+-]\d\d:?\d\d)$/i.test(value)) return Date.parse(value);
  const [d, t] = value.split('T');
  return wallToUtc(d, t, tz);
}

/** Does [s, e] overlap 08:00-22:00 SAST on any day? */
function overlapsSAHours(s: number, e: number): boolean {
  if (e - s >= DAY) return true;
  const firstDay = Math.floor((s + SAST_OFFSET) / DAY);
  for (const d of [firstDay, firstDay + 1]) {
    const open = d * DAY - SAST_OFFSET + SA_OPEN * HOUR;
    const close = d * DAY - SAST_OFFSET + SA_CLOSE * HOUR;
    if (Math.max(s, open) < Math.min(e, close)) return true;
    if (s === e && s >= open && s <= close) return true;
  }
  return false;
}

/**
 * Can a South African join this online event at a reasonable hour?
 * - With times: true if the live span overlaps 08:00-22:00 SAST.
 * - Date-only with a timezone: true if 09:00-17:00 there overlaps 08:00-22:00 SAST on any day.
 * - Date-only without a timezone (async submission windows): true.
 * shortcut: no per-session schedule field, so multi-day events with times count as friendly if any
 * moment of the span is; add a sessions field if that proves too generous.
 */
export function saFriendly(event: Event): boolean {
  const { start, end, timezone } = event;
  if (start.includes('T') || end.includes('T')) {
    const tz = timezone ?? SA_TZ;
    return overlapsSAHours(toMs(start, tz, false), toMs(end, tz, true));
  }
  if (!timezone) return true;
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    days.push(d);
    if (days.length > MAX_WORKDAY_SCAN) return true;
  }
  return days.some((d) => overlapsSAHours(wallToUtc(d, WORK_START, timezone), wallToUtc(d, WORK_END, timezone)));
}
