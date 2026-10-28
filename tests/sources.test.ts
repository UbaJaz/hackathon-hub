// @ts-ignore no @types/node in this project
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { eventsFromHtml, jsonLdSource } from '../scripts/scrape/jsonld';
import { mlhEvents, sourceUrls } from '../scripts/scrape/more';
import { normalise } from '../scripts/scrape/pipeline';

const fixture = (name: string): string => readFileSync(`tests/fixtures/${name}`, 'utf8');

afterEach(() => vi.unstubAllGlobals());

describe('mlh season page', () => {
  const events = mlhEvents(fixture('mlh-season.html'));
  it('keeps SA in-person and digital-only events; drops other countries and bad URLs', () => {
    expect(events.map((e) => e.title)).toEqual(['CT Hack', 'Global Digital Hack']);
  });
  it('maps place and mode, and passes validation', () => {
    expect(events[0]).toMatchObject({ mode: 'in-person', country: 'ZA', city: 'Cape Town', province: 'Western Cape', start: '2026-11-14', end: '2026-11-15' });
    expect(events[1]).toMatchObject({ mode: 'online', country: null });
    events.forEach((e) => expect(() => normalise(e)).not.toThrow());
  });
});

describe('zindi / always-relevant pages', () => {
  it('keeps a competition whose title has no hackathon keyword only when always is set', () => {
    expect(eventsFromHtml(fixture('zindi.html'), 'zindi')).toEqual([]);
    const [e] = eventsFromHtml(fixture('zindi.html'), 'zindi', true);
    expect(e).toMatchObject({ id: 'zindi-predict-maize-yield', mode: 'online', country: null, organiser: 'Zindi' });
  });
});

describe('data/sources.json', () => {
  it('lists valid http(s) URLs for the SA company and university pages', () => {
    const urls = sourceUrls();
    expect(urls.length).toBeGreaterThanOrEqual(9);
    expect(urls.every((u) => URL.canParse(u))).toBe(true);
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
