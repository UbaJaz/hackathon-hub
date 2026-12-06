import { describe, expect, it } from 'vitest';
// @ts-ignore no @types/node in this project
import { readFileSync } from 'node:fs';
import { addEvent, prefillFromHtml } from '../scripts/add/prefill';
import { weekMessage } from '../scripts/week/message';
import type { Event } from '../src/lib/events';

const fx = (n: string) => readFileSync(`tests/fixtures/${n}`, 'utf8');
const ev = (o: Partial<Event>): Event => ({
  id: 'x', title: 'T', organiser: 'O', kind: 'meetup', mode: 'in-person', country: 'ZA', province: 'Western Cape', city: 'Cape Town',
  start: '2026-12-09T18:00:00+02:00', end: '2026-12-09T20:00:00+02:00', url: 'https://e.org/x', tags: [], source: 's', verified: true, dates_estimated: false, ...o,
});

describe('add prefill', () => {
  it('reads a JSON-LD Event', () => {
    expect(prefillFromHtml(fx('add-jsonld.html'), 'https://example.org/maker')).toMatchObject({
      title: 'Cape Town Maker Night', organiser: 'Maker Guild', venue: 'The Workshop', city: 'Cape Town', start: '2026-12-10T18:00:00+02:00', price: 'free', audience: 'university',
    });
  });
  it('falls back to og: tags and defaults', () => {
    expect(prefillFromHtml(fx('add-og.html'), 'https://example.org/r')).toMatchObject({ title: 'Robotics Open Day', organiser: 'UCT Robotics', city: 'Cape Town', url: 'https://example.org/r' });
  });
});

describe('add flow', () => {
  const run = (events: Event[], answers: Record<string, string>, d = prefillFromHtml(fx('add-jsonld.html'), 'https://example.org/maker')) =>
    addEvent(events, d, async (f) => answers[f] ?? '', '2026-12-03');
  it('adds a verified event from the prefill with blank answers', async () => {
    const events: Event[] = [];
    const { result, event } = await run(events, {});
    expect(result).toBe('added');
    expect(events).toEqual([event]);
    expect(event).toMatchObject({ verified: true, city: 'Cape Town', price: 'free', audience: ['university'], title: 'Cape Town Maker Night' });
  });
  it("'-' clears a field and a typed value overrides", async () => {
    const { event } = await run([], { venue: '-', price: 'R50', repeat_day: 'wed', repeat_until: '2027-03-31' });
    expect(event.venue).toBeUndefined();
    expect(event).toMatchObject({ price: 'R50', repeats: { every: 'week', day: 'wed', until: '2027-03-31' } });
  });
  it('rejects a bad field and an ended event without touching the list', async () => {
    const events: Event[] = [];
    await expect(run(events, { kind: 'party' })).rejects.toThrow(/invalid event/);
    await expect(run(events, { start: '2026-11-01', end: '2026-11-02' })).rejects.toThrow(/already ended/);
    expect(events).toEqual([]);
  });
});

describe('week message', () => {
  const MON = '2026-12-07'; // week Mon 7 - Sun 13 Dec
  it('groups by day with SAST times, repeats, online and price', () => {
    const msg = weekMessage([
      ev({ id: 'a', title: 'Maker Night', start: '2026-12-09T18:00:00+02:00', end: '2026-12-09T20:00:00+02:00', venue: 'The Workshop', price: 'R50' }),
      ev({ id: 'b', title: 'Late Talk', mode: 'online', city: null, province: null, start: '2026-12-09T20:00:00Z', end: '2026-12-09T21:00:00Z' }),
      ev({ id: 'c', title: 'Lean Startup', mode: 'online', start: '2026-11-04T18:00:00+02:00', end: '2026-11-04T19:00:00+02:00', repeats: { every: 'week', day: 'wed', time: '18:00' }, price: 'free' }),
      ev({ id: 'd', title: 'Next Week', start: '2026-12-15T10:00:00+02:00', end: '2026-12-15T11:00:00+02:00' }),
    ], MON);
    const lines = msg.split('\n');
    expect(lines[0]).toBe('This week in Cape Town tech & science (Mon 7 - Sun 13 Dec)');
    expect(msg.match(/\*Wednesday 9 Dec\*/g)).toHaveLength(1); // one heading for three events
    expect(msg).toContain('*Maker Night*\n18:00 SAST | The Workshop, Cape Town | R50');
    expect(msg).toContain('*Lean Startup*\n18:00 SAST | Online | Free');
    expect(msg).toContain('*Late Talk*\n22:00 SAST | Online'); // 20:00Z is 22:00 SAST
    expect(msg).not.toContain('Next Week');
    expect(msg.indexOf('Maker Night')).toBeLessThan(msg.indexOf('Late Talk'));
  });
  it('ends with the site line only when a site URL is given', () => {
    const e = [ev({})];
    expect(weekMessage(e, MON)).not.toMatch(/More events/);
    expect(weekMessage(e, MON, 'https://hub.example.co.za').endsWith('More events: https://hub.example.co.za')).toBe(true);
  });
  it('caps at 4000 characters and says how many were left out', () => {
    const many = Array.from({ length: 60 }, (_, i) => ev({ id: `e${i}`, title: `Event number ${i} ${'x'.repeat(40)}`, url: `https://e.org/${i}/${'p'.repeat(40)}` }));
    const msg = weekMessage(many, MON, 'https://hub.example.co.za');
    expect(msg.length).toBeLessThanOrEqual(4000);
    expect(msg).toMatch(/\+ (\d+) more not shown/);
    const shown = (msg.match(/\*Event number/g) ?? []).length;
    expect(shown + Number(msg.match(/\+ (\d+) more/)![1])).toBe(60);
    expect(msg.endsWith('https://hub.example.co.za')).toBe(true);
  });
  it('says so when nothing is on', () => {
    expect(weekMessage([], MON)).toContain('No events listed yet.');
  });
  it('lists events already under way once under "Still open", after the days', () => {
    const msg = weekMessage([
      ev({ id: 'long', title: 'Long Challenge', mode: 'online', start: '2026-08-01', end: '2027-04-30' }),
      ev({ id: 'meet', title: 'Wed Meetup' }),
    ], MON);
    expect(msg).toMatch(/\*Wednesday 9 Dec\*\n\n\*Wed Meetup\*[\s\S]*\*Still open\*\n\n\*Long Challenge\* \(until 30 Apr\)/);
    expect(msg).not.toMatch(/All day \| Online/);
  });
  it('leaves out high-school-only events, like the site default view', () => {
    const msg = weekMessage([ev({ id: 'hs', title: 'School Expo', audience: ['high-school'] }), ev({ id: 'both', title: 'Open Day', audience: ['high-school', 'university'] })], MON);
    expect(msg).not.toContain('School Expo');
    expect(msg).toContain('Open Day');
  });
  it('on a Sunday the header covers the coming week', () => {
    expect(weekMessage([], '2026-12-13').split('\n')[0]).toBe('This week in Cape Town tech & science (Sun 13 - Sun 20 Dec)');
    const msg = weekMessage([ev({ title: 'Thursday Meetup', start: '2026-12-10T18:00:00+02:00', end: '2026-12-10T20:00:00+02:00' })], '2026-12-06');
    expect(msg.split('\n')[0]).toBe('This week in Cape Town tech & science (Sun 6 - Sun 13 Dec)');
    expect(msg).toContain('Thursday Meetup');
  });
});
