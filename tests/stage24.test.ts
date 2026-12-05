import { describe, expect, it } from 'vitest';
import { prefillFromHtml } from '../scripts/add/prefill';
import { acceptEvent, buildEvent } from '../scripts/review/convert';
import { weekMessage } from '../scripts/week/message';
import { parseEvents, validateEvent, type Event } from '../src/lib/events';
import { occurrences } from '../src/lib/repeats';
import { formatDate } from '../src/lib/view';

const ev = (o: Partial<Event>): Event => ({
  id: 'x', title: 'T', organiser: 'O', kind: 'meetup', mode: 'in-person', country: 'ZA', province: 'Western Cape', city: 'Cape Town',
  start: '2026-12-09T18:00:00+02:00', end: '2026-12-09T20:00:00+02:00', url: 'https://e.org/x', tags: [], source: 's', verified: true, dates_estimated: false, ...o,
});
const ld = (o: object) => `<script type="application/ld+json">${JSON.stringify({ '@type': 'Event', name: 'N', startDate: '2026-12-10T18:00:00+00:00', endDate: '2026-12-10T20:00:00+00:00', ...o })}</script>`;

describe('stage 24', () => {
  const d = { title: 'Weekly', organiser: 'O', kind: 'meetup', mode: 'in-person', country: 'ZA', city: 'Cape Town', start: '2026-09-02T18:00', end: '2026-09-02T20:00', url: 'https://e.org/w', price: 'free', repeat_day: 'wed' };
  it('accepts a repeating event whose first date has passed unless until has', () => {
    expect(acceptEvent([], { ...d }, '2026-12-05').result).toBe('added');
    expect(() => acceptEvent([], { ...d, repeat_until: '2026-11-30' }, '2026-12-05')).toThrow('already ended');
    expect(buildEvent(d).repeats).toMatchObject({ day: 'wed' });
  });
  it('prefill: non-SA event clears the Cape Town defaults, online keeps null country', () => {
    const london = prefillFromHtml(ld({ location: { '@type': 'Place', name: 'Hall', address: { addressLocality: 'London', addressCountry: 'GB' } } }), 'https://e.org/l');
    expect(london).toMatchObject({ city: '', province: '', country: '' });
    const online = prefillFromHtml(ld({ eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode', location: { '@type': 'VirtualLocation', url: 'https://e.org' } }), 'https://e.org/o');
    expect(online.country).toBe('');
  });
  it('occurrences: no registration_closes copy; overnight event under way is first', () => {
    const w = ev({ start: '2026-11-06T22:00:00+02:00', end: '2026-11-07T02:00:00+02:00', registration_closes: '2026-11-06', repeats: { every: 'week', day: 'fri' } });
    const o = occurrences(w, '2026-12-05', '2026-12-31');
    expect(o[0].start).toBe('2026-12-04T22:00:00+02:00');
    expect(o.every((x) => !x.registration_closes)).toBe(true);
  });
  it('validateEvent: repeats null is absent; repeats need SAST timezone', () => {
    expect(validateEvent({ ...ev({}), repeats: null }).repeats).toBeUndefined();
    expect(parseEvents([{ ...ev({}), repeats: null }], new Date('2026-12-05T10:00:00Z'))).toHaveLength(1);
    expect(() => validateEvent({ ...ev({}), timezone: 'Europe/London', repeats: { every: 'week', day: 'wed' } })).toThrow('bad repeats');
    expect(() => validateEvent({ ...ev({}), timezone: 'Africa/Johannesburg', repeats: { every: 'week', day: 'wed' } })).not.toThrow();
  });
  it("short September is 'Sep'", () => {
    expect(formatDate('2026-09-14')).toBe('14 Sep 2026');
    expect(formatDate('2026-09-14T09:00:00+02:00')).toBe('14 Sep 2026, 09:00 SAST');
    expect(weekMessage([ev({ start: '2026-09-15T18:00:00+02:00', end: '2026-09-15T19:00:00+02:00' })], '2026-09-14')).toContain('Mon 14 - Sun 20 Sep');
  });
});
