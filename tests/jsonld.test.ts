// @ts-ignore no @types/node in this project
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { eventLinks, eventsFromHtml, jsonLdEvents } from '../scripts/scrape/jsonld';
import { normalise } from '../scripts/scrape/pipeline';

const fixture = (name: string): string => readFileSync(`tests/fixtures/${name}`, 'utf8');

describe('eventbrite search page (ItemList JSON-LD)', () => {
  const html = fixture('eventbrite-search.html');
  it('finds every Event despite a broken JSON-LD block', () => {
    expect(jsonLdEvents(html)).toHaveLength(4);
  });
  const events = eventsFromHtml(html, 'eventbrite');
  it('keeps relevant SA events, drops other countries and non-hackathons', () => {
    expect(events.map((e) => e.id)).toEqual([
      'eventbrite-joburg-fintech-hackathon-2026-tickets-1234567890',
      'eventbrite-cape-town-climate-data-challenge-tickets-2222222222',
    ]);
  });
  it('maps venue to province and city via places.ts', () => {
    expect(events[0]).toMatchObject({
      mode: 'in-person', country: 'ZA', province: 'Gauteng', city: 'Johannesburg', kind: 'hackathon',
      organiser: 'FinTech Guild', venue: 'Wits Tshimologong Digital Innovation Precinct',
      start: '2026-11-14T09:00:00+02:00', verified: false,
    });
    expect(events[1]).toMatchObject({
      mode: 'hybrid', country: 'ZA', province: 'Western Cape', city: 'Cape Town', kind: 'competition',
      organiser: 'Climate Labs', end: '2026-12-06',
    });
  });
  it('produces events that pass validation', () => {
    expect(() => events.forEach(normalise)).not.toThrow();
  });
});

describe('luma pages', () => {
  it('maps a @graph event; offset-less times become SAST and the region gives the province', () => {
    const [e] = eventsFromHtml(fixture('luma-event.html'), 'luma');
    expect(e).toMatchObject({
      id: 'luma-pta-build-night', city: 'Pretoria', province: 'Gauteng', timezone: 'Africa/Johannesburg',
      organiser: 'Thandi M', tags: ['ai', 'beginner friendly'],
    });
    expect(() => normalise(e)).not.toThrow();
  });
  it('maps an online event to worldwide', () => {
    const [e] = eventsFromHtml(fixture('luma-online.html'), 'luma');
    expect(e).toMatchObject({ mode: 'online', country: null });
    expect(e.timezone).toBeUndefined();
  });
  it('collects single-segment event links only', () => {
    const links = eventLinks(fixture('luma-online.html'), 'https://lu.ma/search?q=x', /^\/(?!discover$)[a-z0-9][a-z0-9-]{3,}$/i);
    expect(links).toEqual(['https://lu.ma/pta-build-night', 'https://lu.ma/agents-hack']);
  });
});
