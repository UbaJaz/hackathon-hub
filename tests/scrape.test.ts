import { describe, expect, it } from 'vitest';
import fixture from './fixtures/devpost.json';
import { parse, parsePeriod } from '../scripts/scrape/devpost';
import { dedupe, merge, normalise, normaliseUrl } from '../scripts/scrape/pipeline';
import type { Event } from '../src/lib/events';

const base: Event = {
  id: 'x', title: 'Some Hackathon', organiser: 'Org', kind: 'hackathon', mode: 'online', country: null,
  start: '2026-11-01', end: '2026-11-03', url: 'https://x.example/', tags: [], source: 't', verified: false,
  dates_estimated: false,
};
const ev = (o: Partial<Event>): Event => ({ ...base, ...o });

describe('parsePeriod', () => {
  it('handles the Devpost formats', () => {
    expect(parsePeriod('Oct 16 - Nov 10, 2026')).toEqual({ start: '2026-10-16', end: '2026-11-10' });
    expect(parsePeriod('Nov 20 - 22, 2026')).toEqual({ start: '2026-11-20', end: '2026-11-22' });
    expect(parsePeriod('Dec 30, 2026 - Jan 15, 2027')).toEqual({ start: '2026-12-30', end: '2027-01-15' });
    expect(parsePeriod('Dec 30 - Jan 15, 2027')).toEqual({ start: '2026-12-30', end: '2027-01-15' });
    expect(parsePeriod('Oct 29, 2026')).toEqual({ start: '2026-10-29', end: '2026-10-29' });
  });
  it('returns null for junk', () => {
    expect(parsePeriod('sometime soon')).toBeNull();
  });
});

describe('devpost parse (fixture)', () => {
  const events = parse(fixture.hackathons);
  it('keeps online and African events, drops others and broken entries', () => {
    expect(events.map((e) => e.id)).toEqual(['devpost-global-ai-hack', 'devpost-cpt-build', 'devpost-nairobi-fintech']);
  });
  it('maps fields', () => {
    const [online, cpt, nairobi] = events;
    expect(online).toMatchObject({ mode: 'online', country: null, prize: '$67,500', organiser: 'Acme Corp' });
    expect(online.tags).toEqual(['machine-learning/ai', 'beginner-friendly']);
    expect(cpt).toMatchObject({ mode: 'in-person', country: 'ZA', province: 'Western Cape', city: 'Cape Town' });
    expect(cpt.prize).toBeUndefined();
    expect(nairobi).toMatchObject({ country: 'KE', city: null, organiser: 'Devpost', start: '2026-12-30', end: '2027-01-15' });
  });
  it('produces events that pass validation', () => {
    expect(() => events.forEach(normalise)).not.toThrow();
  });
});

describe('pipeline', () => {
  it('normalises urls', () => {
    expect(normaliseUrl('https://www.Foo.com/a/?utm=1#x')).toBe('foo.com/a');
  });
  it('dedupes by url and by similar title + date', () => {
    const out = dedupe([
      ev({ id: 'a', url: 'https://a.example/x?ref=1' }),
      ev({ id: 'b', url: 'https://a.example/x/', title: 'Other' }),
      ev({ id: 'c', url: 'https://c.example/', title: 'Some Hackathon 2026' }),
      ev({ id: 'd', url: 'https://d.example/', title: 'Some Hackathon', start: '2026-11-02' }),
    ]);
    expect(out.map((e) => e.id)).toEqual(['a', 'd']);
  });
  it('never overwrites verified entries, adds new ones, refreshes unverified same-id ones', () => {
    const verified = ev({ id: 'v', url: 'https://v.example/', title: 'Verified One', verified: true, prize: 'R1' });
    const stale = ev({ id: 's', url: 'https://s.example/', title: 'Stale One' });
    const r = merge([verified, stale], [
      ev({ id: 'v2', url: 'https://v.example/?ref=1', title: 'Verified One', prize: 'R999' }),
      ev({ id: 'v', url: 'https://v.example/', title: 'Verified One', prize: 'R999' }),
      ev({ id: 's', url: 'https://s.example/', title: 'Stale One', prize: 'R5' }),
      ev({ id: 'n', url: 'https://n.example/', title: 'Brand New' }),
    ]);
    expect(r).toMatchObject({ added: 1, updated: 1, skipped: 1 });
    expect(r.events.find((e) => e.id === 'v')?.prize).toBe('R1');
    expect(r.events.find((e) => e.id === 's')?.prize).toBe('R5');
    expect(r.events).toHaveLength(3);
  });
});
