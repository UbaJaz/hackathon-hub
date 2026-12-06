import { addDays, todayInSA, toMs } from './dates';
import type { Event } from './events';
import { nearMe, onlineSouthAfrica } from './modes';
import { nextOccurrence, occurrences } from './repeats';
import { windowEnd } from './view';

/** The coming Sunday (SAST); on Saturday and Sunday, the Sunday of the following week. */
export const weekEnd = (today: string): string => {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, dow === 0 ? 7 : dow === 6 ? 8 : 7 - dow);
};

export const day = (v: string, e: Event, isEnd: boolean) => (v.includes('T') ? todayInSA(new Date(toMs(v, e.timezone, isEnd))) : v);
const CAPE_TOWN = { city: 'Cape Town', radiusKm: 50 };

/**
 * `week`: Cape Town (50 km) events plus online SA events running from today to the coming Sunday, repeats
 * included, sorted by start. `later`: the rest of Cape Town's window, repeats by their next occurrence after Sunday.
 */
export function weekView(events: Event[], today: string): { week: Event[]; later: Event[] } {
  const sun = weekEnd(today);
  const end = windowEnd(today);
  const cape = nearMe(events, CAPE_TOWN);
  const online = onlineSouthAfrica(events).filter((e) => !cape.includes(e));
  const week = [...cape, ...online]
    .flatMap((e) => occurrences(e, today, sun))
    .filter((e) => day(e.start, e, false) <= sun && day(e.end, e, true) >= today)
    .sort((a, b) => toMs(a.start, a.timezone) - toMs(b.start, b.timezone));
  const after = addDays(sun, 1);
  const later = cape
    .flatMap((e) => (e.repeats ? (nextOccurrence(e, after, end) ?? []) : [e]))
    .filter((e) => day(e.start, e, false) >= after && day(e.start, e, false) <= end)
    .sort((a, b) => toMs(a.start, a.timezone) - toMs(b.start, b.timezone));
  return { week, later };
}
