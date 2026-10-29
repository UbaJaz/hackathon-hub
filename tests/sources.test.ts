// @ts-ignore no @types/node in this project
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { eventsFromHtml, jsonLdSource } from '../scripts/scrape/jsonld';
import { mlhEvents, mlhPlace, sourceUrls, zindi, zindiEvents } from '../scripts/scrape/more';
import { normalise } from '../scripts/scrape/pipeline';

const fixture = (name: string): string => readFileSync(`tests/fixtures/${name}`, 'utf8');

afterEach(() => vi.unstubAllGlobals());

describe('mlh season page', () => {
  const events = mlhEvents(fixture('mlh-season.html'));
  it('keeps SA physical/hybrid and digital events; drops US towns and bad ones', () => {
    expect(events.map((e) => e.title)).toEqual(['CT Hack', 'Joburg Hybrid Hack', 'Global Digital Hack', 'Joburg Province Hack']);
  });
  it('maps place, mode, url and id, and passes validation', () => {
    expect(events[0]).toMatchObject({ id: 'mlh-ct-hack-2026', mode: 'in-person', country: 'ZA', city: 'Cape Town', province: 'Western Cape', start: '2026-11-14T00:00:00Z', url: 'https://www.mlh.com/events/ct-hack-2026/prizes' });
    expect(events[1]).toMatchObject({ mode: 'hybrid', country: 'ZA', city: 'Johannesburg', url: 'https://joburghack.example.com/' });
    expect(events[2]).toMatchObject({ mode: 'online', country: null });
    expect(events[3]).toMatchObject({ city: 'Johannesburg', province: 'Gauteng' });
    events.forEach((e) => expect(() => normalise(e)).not.toThrow());
  });
  it('mlhPlace never makes ZA from a 2-letter code or a lone town', () => {
    for (const l of ['Durham, NC', 'Bethlehem, PA', 'Worcester, MA', 'Newcastle', 'Cape Town, WC', 'Lagos, Nigeria']) expect(mlhPlace(l)).toBeNull();
    expect(mlhPlace('Durban, South Africa')).toMatchObject({ city: 'Durban' });
    expect(mlhPlace('Somewhere, ZA')).toEqual({ city: null, province: null });
  });
  it('a page without the data script gives nothing', () => {
    expect(mlhEvents('<html></html>')).toEqual([]);
  });
});

describe('zindi api', () => {
  const page = JSON.parse(fixture('zindi.json'));
  const events = zindiEvents([page]);
  it('keeps open, unrestricted competitions of any kind', () => {
    expect(events.map((e) => e.id)).toEqual(['zindi-predict-maize-yield', 'zindi-sa-bank-hackathon', 'zindi-points-only']);
    expect(events.map((e) => e.kind)).toEqual(['competition', 'hackathon', 'competition']);
    events.forEach((e) => expect(() => normalise(e)).not.toThrow());
  });
  it('sets country, prize and url from the item', () => {
    expect(events[0]).toMatchObject({ mode: 'online', country: null, prize: '$10 000 USD', url: 'https://zindi.africa/competitions/predict-maize-yield' });
    expect(events[1]).toMatchObject({ country: 'ZA', prize: 'R25 000 ZAR' });
    expect(events[2].country).toBe('ZA'); // title mentions South Africa
    expect(events[2].prize).toBeUndefined(); // Points are not a prize
  });
  it('pages until a short page', async () => {
    const full = { data: Array.from({ length: 50 }, (_, i) => ({ ...page.data[0], id: i })) };
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify(calls.length < 3 ? full : page));
    });
    const raw = await zindi.fetch();
    expect(raw).toHaveLength(3);
    // 0-indexed: page 0 holds the open competitions
    expect(calls[0]).toContain('page=0&per_page=50');
    expect(calls[1]).toContain('page=1&per_page=50');
  });
});

describe('data/sources.json', () => {
  it('lists valid http(s) URLs for the SA pages that still load', () => {
    const urls = sourceUrls();
    expect(urls.length).toBeGreaterThanOrEqual(1);
    expect(urls.every((u) => URL.canParse(u))).toBe(true);
  });
});

describe('json-ld ids', () => {
  it('differ for the same path on different hosts', () => {
    const page = (host: string) => `<script type="application/ld+json">${JSON.stringify({ '@type': 'Event', name: 'Campus Hackathon', url: `https://${host}/events/hackathon/`, startDate: '2026-11-14', endDate: '2026-11-15', eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode' })}</script>`;
    const ids = [page('wits.ac.za'), page('up.ac.za')].flatMap((h) => eventsFromHtml(h, 'sites')).map((e) => e.id);
    expect(ids).toEqual(['sites-wits-ac-za-events-hackathon', 'sites-up-ac-za-events-hackathon']);
  });
});

describe('scraper fetches', () => {
  it('pass an abort signal (20 s timeout)', async () => {
    const signals: unknown[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: any) => {
      signals.push(init?.signal);
      return new Response('{"data":[]}');
    });
    await zindi.fetch();
    await jsonLdSource({ name: 'x', searchUrls: ['https://x.example.com/'] }).fetch();
    expect(signals).toHaveLength(2);
    signals.forEach((s) => expect(s).toBeInstanceOf(AbortSignal));
  });
});

describe('generic sites source', () => {
  it('one failing page does not stop the others, and a page list is read at fetch time', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('bad') ? new Response('', { status: 404 }) : new Response(fixture('eventbrite-search.html')),
    );
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const src = jsonLdSource({ name: 'sites', searchUrls: [], urls: () => ['https://bad.example.com/e', 'https://good.example.com/e'] });
    vi.useFakeTimers();
    const p = src.fetch();
    await vi.runAllTimersAsync();
    const raw = await p;
    vi.useRealTimers();
    expect(raw).toHaveLength(1);
    expect(src.parse(raw).length).toBeGreaterThan(0);
  });
});
