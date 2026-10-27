import type { Event } from './events';
import { SA_TZ, addDays, toMs, wallToUtc } from './dates';
import { findCity, findProvince } from './places';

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
 * Events whose city is missing or not in places.ts are kept only if their province is the city's province.
 */
export function nearMe(events: Event[], opts: NearMeOptions): Event[] {
  const inSA = events.filter((e) => e.country === 'ZA' && e.mode !== 'online');
  if (opts.city) {
    const centre = findCity(opts.city);
    if (!centre) return [];
    return inSA.filter((e) => {
      const p = findCity(e.city);
      if (p) return haversineKm(centre.lat, centre.lon, p.lat, p.lon) <= opts.radiusKm;
      return findProvince(e.province) === centre.province; // can't place it, so keep it if same province
    });
  }
  if (opts.province) {
    const want = findProvince(opts.province);
    return inSA.filter((e) => !!want && (findProvince(e.province) ?? findCity(e.city)?.province) === want);
  }
  return inSA;
}

/** Online or hybrid events in South Africa (hybrid ones also show in nearMe). */
export function onlineSouthAfrica(events: Event[]): Event[] {
  return events.filter((e) => e.mode !== 'in-person' && e.country === 'ZA');
}

/** Online or hybrid events outside South Africa that an SA student can join at a sensible hour. */
export function onlineWorldwide(events: Event[]): Event[] {
  return events.filter((e) => e.mode !== 'in-person' && e.country !== 'ZA' && saFriendly(e));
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
