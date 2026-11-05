import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/devpost.json';
import { devpost, parse, parsePeriod } from '../scripts/scrape/devpost';
import { eventsFromHtml } from '../scripts/scrape/jsonld';
import {
  dedupe, inWindow, merge, normalise, normaliseTags, normaliseUrl, prune, sameEvent,
} from '../scripts/scrape/pipeline';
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
  it('keeps online and South African events, drops others (incl. rest of Africa) and broken entries', () => {
    expect(events.map((e) => e.id)).toEqual(['devpost-global-ai-hack', 'devpost-cpt-build']);
  });
  it('maps fields', () => {
    const [online, cpt] = events;
    expect(online).toMatchObject({ mode: 'online', country: null, prize: '$67,500', organiser: 'Acme Corp' });
    expect(online.tags).toEqual(['machine-learning/ai', 'beginner-friendly']);
    expect(cpt).toMatchObject({ mode: 'in-person', country: 'ZA', province: 'Western Cape', city: 'Cape Town' });
    expect(cpt.prize).toBeUndefined();
  });
  it('produces events that pass validation', () => {
    expect(() => events.forEach(normalise)).not.toThrow();
  });
});

const hack = (o: Record<string, unknown>) => ({
  title: 'T', url: 'https://t.devpost.com/', submission_period_dates: 'Nov 20 - 22, 2026',
  displayed_location: { location: 'Online' }, themes: [], ...o,
});
const loc = (location: string) => parse([hack({ displayed_location: { location } })])[0];

describe('devpost parse rules', () => {
  it('a bad URL or a throwing item does not drop the rest', () => {
    const boom = { get title(): string { throw new Error('boom'); } };
    const out = parse([hack({ url: 'https:// example.com/e' }), boom, hack({ url: 'https://ok.devpost.com/' })]);
    expect(out.map((e) => e.id)).toEqual(['devpost-ok']);
  });
  it('skips invite-only listings and zero prizes', () => {
    expect(parse([hack({ invite_only: true })])).toEqual([]);
    expect(parse([hack({ prize_amount: '₹ 0' })])[0].prize).toBeUndefined();
    expect(parse([hack({ prize_amount: '$<span>1,500</span>' })])[0].prize).toBe('$1,500');
  });
  it('finds the SA place in any comma part', () => {
    expect(loc('Braamfontein, Johannesburg, South Africa')).toMatchObject({ country: 'ZA', city: 'Johannesburg', province: 'Gauteng' });
    expect(loc('Cape Town')).toMatchObject({ country: 'ZA', city: 'Cape Town' });
    expect(loc('Johannesburg, Gauteng')).toMatchObject({ country: 'ZA', city: 'Johannesburg' });
    expect(loc('Republic of South Africa')).toMatchObject({ country: 'ZA', city: null });
    expect(loc('Nairobi, Kenya')).toBeUndefined();
  });
});

describe('devpost fetch', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('pages until meta.total_count is reached', async () => {
    const pages = [[1, 2, 3], [4, 5, 6], [7]].map((ids) => ids.map((id) => hack({ id })));
    const fetchMock = vi.fn(async (url: string) => {
      const n = +/page=(\d+)/.exec(url)![1];
      return { ok: true, json: async () => ({ hackathons: pages[n - 1] ?? [], meta: { total_count: 7 } }) };
    });
    vi.stubGlobal('fetch', fetchMock);
    expect(await devpost.fetch()).toHaveLength(7);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('stops on an empty page', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => ({ hackathons: url.endsWith('page=1') ? [hack({})] : [], meta: { total_count: 99 } }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await devpost.fetch()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('sameEvent', () => {
  it('keeps different titles on the same day apart', () => {
    expect(sameEvent(ev({ title: 'AI Hackathon 2026', url: 'https://a/' }), ev({ title: 'Women in AI Hackathon 2026', url: 'https://b/' }))).toBe(false);
    expect(sameEvent(ev({ title: 'Hack', url: 'https://a/' }), ev({ title: 'Hack Day Durban', url: 'https://b/' }))).toBe(false);
  });
  it('compares start days in SAST and requires the same mode and country', () => {
    const a = ev({ title: 'Same Hack', url: 'https://a/', start: '2026-11-14' });
    expect(sameEvent(a, ev({ title: 'Same Hack', url: 'https://b/', start: '2026-11-13T22:00:00Z' }))).toBe(true);
    expect(sameEvent(a, ev({ title: 'Same Hack', url: 'https://b/', mode: 'in-person' }))).toBe(false);
    expect(sameEvent(a, ev({ title: 'Same Hack', url: 'https://b/', country: 'ZA' }))).toBe(false);
  });
});

describe('merge, window and tags', () => {
  it('matches by id before falling back to a fuzzy match', () => {
    const fuzzy = ev({ id: 'f', url: 'https://f/', title: 'Same Hack' });
    const stale = ev({ id: 's', url: 'https://s/', title: 'Other', prize: 'R1' });
    const r = merge([fuzzy, stale], [ev({ id: 's', url: 'https://s2/', title: 'Same Hack', prize: 'R2' })]);
    expect(r).toMatchObject({ updated: 1, skipped: 0 });
    expect(r.events.find((e) => e.id === 's')?.prize).toBe('R2');
  });
  it('drops scraped events outside the window and prunes stale unverified scraper entries only', () => {
    const today = '2026-11-01';
    expect(inWindow(ev({ start: '2027-11-02', end: '2027-11-03' }), today)).toBe(false);
    expect(inWindow(ev({ start: '2026-10-01', end: '2026-10-31' }), today)).toBe(false);
    expect(inWindow(ev({ start: '2026-10-01', end: '2026-11-01' }), today)).toBe(true);
    const old = { start: '2026-10-01', end: '2026-10-05' };
    const kept = prune([
      ev({ id: 'a', source: 'devpost.com', ...old }), ev({ id: 'b', source: 'devpost.com', verified: true, ...old }),
      ev({ id: 'c', source: 'eventbrite.com search listing', ...old }), ev({ id: 'd', source: 'luma' }),
    ], today);
    expect(kept.map((e) => e.id)).toEqual(['b', 'c', 'd']);
  });
  it('maps tag variants', () => {
    expect(normaliseTags(['Machine-Learning/AI', 'machine-learning', 'Beginner', 'E-commerce/Retail', 'Low/No-Code', 'web']))
      .toEqual(['ai', 'beginner-friendly', 'ecommerce', 'no-code', 'web']);
  });
});

describe('jsonld bad items', () => {
  it('a bad URL does not drop the rest', () => {
    const ld = (url: string) => ({ '@type': 'Event', name: 'X Hackathon', url, startDate: '2026-11-10', eventAttendanceMode: 'OnlineEventAttendanceMode' });
    const html = `<script type="application/ld+json">${JSON.stringify([ld('https:// example.com/e'), ld('https://ok.example/e1')])}</script>`;
    expect(eventsFromHtml(html, 'luma').map((e) => e.id)).toEqual(['luma-ok-example-e1']);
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
