// Killer tests for mutants that survived stages 18-23 (M14, M17, M20, M21, M25, M30, M33, M38).
import { describe, expect, it } from 'vitest';
import { extractCandidate } from '../scripts/linkedin/extract';
import { weekMessage } from '../scripts/week/message';
import { ogTags } from '../vite.og';
import { googleCalendarUrl } from './lib/calendar';
import { parseEvents, type Event } from './lib/events';
import { occurrences } from './lib/repeats';
import { weekView } from './lib/week';

const ev = (o: Partial<Event> = {}): Event => ({
  id: 'e1', title: 'Cape Hack', organiser: 'UCT', kind: 'hackathon', mode: 'in-person', country: 'ZA', province: 'Western Cape', city: 'Cape Town',
  start: '2026-12-10', end: '2026-12-10', url: 'https://uct.ac.za/hack', tags: [], source: 's', verified: true, dates_estimated: false, ...o,
});

describe('regression3', () => {
  it('M14: an event starting exactly on the window end (today + 1 year) is in "later"', () => {
    const { later } = weekView([ev({ start: '2027-12-05', end: '2027-12-05' })], '2026-12-05');
    expect(later.map((e) => e.id)).toEqual(['e1']);
  });

  it('M17: a date-only series with a time ends at 23:59 SAST on its last day', () => {
    const [o] = occurrences(ev({ start: '2026-11-02', end: '2026-11-04', repeats: { every: 'week', day: 'mon', time: '18:00' } }), '2026-11-02', '2026-12-31');
    expect(o.start).toBe('2026-11-02T18:00:00+02:00');
    expect(o.end).toBe('2026-11-04T23:59:00+02:00');
  });

  it('M20: an event starting today is listed under today, not "Still open"', () => {
    const msg = weekMessage([ev({ start: '2026-12-02T18:00:00+02:00', end: '2026-12-02T20:00:00+02:00' })], '2026-12-02');
    expect(msg).toContain('*Wednesday 2 Dec*');
    expect(msg).not.toContain('Still open');
  });

  it('M21: a week spanning two months names the start month', () => {
    expect(weekMessage([], '2026-12-30')).toContain('(Wed 30 Dec - Sun 3 Jan)');
  });

  it('M25: ogTags escapes a double quote in the site URL', () => {
    const t = ogTags('https://a.com/x"y');
    expect(t).toContain('x&quot;y');
    expect(t).not.toContain('x"y');
  });

  it('M30: a repeating event whose until is today is still listed', () => {
    const raw = ev({ start: '2026-01-05', end: '2026-01-05', repeats: { every: 'week', day: 'mon', until: '2026-11-30' } });
    expect(parseEvents([raw], new Date('2026-11-30T10:00:00Z'))).toHaveLength(1);
    expect(parseEvents([raw], new Date('2026-12-01T10:00:00Z'))).toHaveLength(0);
  });

  it('M33: registration_closes is the last date of a deadline range', () => {
    const c = extractCandidate('Cape Town Hackathon 14 November 2026. Applications close 28-30 September 2026', '2026-09-01');
    expect(c?.registration_closes).toBe('2026-09-30');
  });

  it('M38: the reminder link is titled "Register: <title>"', () => {
    const { href } = googleCalendarUrl(ev({ registration_closes: '2026-12-08' }), '2026-12-05');
    expect(new URL(href).searchParams.get('text')).toBe('Register: Cape Hack');
  });
});
