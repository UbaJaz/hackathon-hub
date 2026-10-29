// @ts-ignore no @types/node in this project
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LUMA_LINK, eventLinks, eventsFromHtml, jsonLdEvents, toEvent } from '../scripts/scrape/jsonld';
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
      'eventbrite-eventbrite-com-e-joburg-fintech-hackathon-2026-tickets-1234567890',
      'eventbrite-eventbrite-com-e-cape-town-climate-data-challenge-tickets-2222222222',
    ]);
  });
  it('drops Durban Wine Tasting even though its description says competition', () => {
    expect(events.some((e) => e.title.includes('Wine'))).toBe(false);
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

describe('luma city pages (ItemList of popular events)', () => {
  it('capetown: keeps relevant SA items, trusts Online attendance mode over a Place', () => {
    const events = eventsFromHtml(fixture('luma-city.html'), 'luma');
    expect(events.map((e) => e.id)).toEqual(['luma-luma-com-nevtwoyc', 'luma-luma-com-robo-finals']);
    expect(events[0]).toMatchObject({
      mode: 'in-person', city: 'Cape Town', province: 'Western Cape', venue: 'The Workshop17',
      start: '2026-11-12T18:00:00+02:00', organiser: 'CT AI Club',
    });
    expect(events[1]).toMatchObject({ mode: 'online', country: null, kind: 'competition' });
    events.forEach((e) => expect(() => normalise(e)).not.toThrow());
  });
  it('joburg: string address, string location with RSA, Online event with a Sandton Place', () => {
    const events = eventsFromHtml(fixture('luma-event.html'), 'luma');
    expect(events.map((e) => e.id)).toEqual(['luma-luma-com-joburg-data', 'luma-luma-com-rosebank-jam', 'luma-luma-com-agents-hack']);
    expect(events[0]).toMatchObject({ mode: 'in-person', country: 'ZA', city: 'Johannesburg', province: 'Gauteng', tags: ['ai', 'beginner friendly'] });
    expect(events[1]).toMatchObject({ city: 'Johannesburg', province: 'Gauteng', kind: 'hackathon' });
    expect(events[2]).toMatchObject({ mode: 'online', country: null });
    events.forEach((e) => expect(() => normalise(e)).not.toThrow());
  });
  it('finds events inside mainEntity and subEvent; suburb maps to its city', () => {
    const events = eventsFromHtml(fixture('luma-online.html'), 'luma');
    expect(events.map((e) => e.id)).toEqual(['luma-luma-com-pta-student', 'luma-luma-com-pta-demo']);
    expect(events.every((e) => e.city === 'Pretoria' && e.province === 'Gauteng')).toBe(true);
  });
  it('offset-less SA times become SAST wall time', () => {
    const e = toEvent({
      '@type': 'Event', name: 'Pretoria Hackathon', url: 'https://luma.com/x1234', startDate: '2026-11-07T17:00:00',
      location: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Pretoria', addressCountry: 'ZA' } },
    }, 'luma')!;
    expect(e.timezone).toBe('Africa/Johannesburg');
  });
  it('relevance: competition needs a tech word in the title; only "hackathon" counts from the description', () => {
    const base = { '@type': 'Event', url: 'https://luma.com/x1234', startDate: '2026-11-07T17:00:00+02:00', location: 'Durban, South Africa' };
    expect(toEvent({ ...base, name: 'Wine Competition', description: 'a coding and data competition' }, 'luma')).toBeNull();
    expect(toEvent({ ...base, name: 'W3Node Nov 2026', description: 'Web3 developer conference and hackathon' }, 'luma')).not.toBeNull();
    expect(toEvent({ ...base, name: 'Robotics Competition' }, 'luma')).not.toBeNull();
  });
  it('rejects non-SA addresses (GB, DE) and unknown strings', () => {
    const base = { '@type': 'Event', name: 'X Hackathon', url: 'https://luma.com/x1234', startDate: '2026-11-07T17:00:00+02:00' };
    expect(toEvent({ ...base, location: 'London, UK' }, 'luma')).toBeNull();
    expect(toEvent({ ...base, location: { '@type': 'Place', address: { addressLocality: 'Cape Town', addressCountry: 'GB' } } }, 'luma')).toBeNull();
  });
  it('link pattern accepts event slugs and rejects site pages', () => {
    const links = eventLinks(fixture('luma-online.html'), 'https://luma.com/joburg', LUMA_LINK);
    expect(links).toEqual(['https://luma.com/pta-build-night', 'https://luma.com/agents-hack']);
    for (const p of ['/discover', '/pricing', '/capetown', '/joburg', '/a/b']) expect(LUMA_LINK.test(p), p).toBe(false);
    expect(LUMA_LINK.test('/nevtwoyc')).toBe(true);
  });
  it('ignores links to other sites (live page linked x.com/<handle>)', () => {
    const html = '<a href="https://x.com/afosterfinley">x</a><a href="/real-event">e</a>';
    expect(eventLinks(html, 'https://luma.com/capetown', LUMA_LINK)).toEqual(['https://luma.com/real-event']);
  });
});
