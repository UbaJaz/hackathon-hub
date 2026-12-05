// @ts-ignore no @types/node in this project
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { eventsFromHtml, priceOf, toEvent } from '../scripts/scrape/jsonld';

const fixture = (n: string) => readFileSync(`tests/fixtures/${n}`, 'utf8');
const base = { '@type': 'Event', url: 'https://example.org/x1234', startDate: '2026-12-12T09:00:00+02:00', location: 'Cape Town, South Africa' };

describe('meetup fixture', () => {
  const events = eventsFromHtml(fixture('meetup-find.html'), 'meetup', false, true);
  const byTitle = (t: string) => events.find((e) => e.title.startsWith(t))!;

  it('keeps a Cape Town in-person tech meetup as kind meetup', () => {
    expect(byTitle('Waffles and WordPress')).toMatchObject({ kind: 'meetup', mode: 'in-person', city: 'Cape Town', country: 'ZA', organiser: 'WordPress Cape Town', audience: ['university', 'professional'] });
    expect(byTitle('Waffles and WordPress').end).toBe(byTitle('Waffles and WordPress').start); // endDate "" means end = start
  });
  it('gives online meetups country ZA (and kind talk for a webinar)', () => {
    expect(byTitle('REMOTE: Lean (Startup) Coffee')).toMatchObject({ mode: 'online', country: 'ZA', kind: 'meetup' });
    expect(byTitle('CDMP Q&A Webinar').kind).toBe('talk');
  });
  it('is not scoped by default: online stays country-less', () => {
    expect(eventsFromHtml(fixture('meetup-find.html'), 'meetup')[2].country).toBeNull();
  });
});

describe('luma fixture with a Person organizer', () => {
  const events = eventsFromHtml(fixture('luma-person.html'), 'luma');
  it('drops lifestyle events and never uses a Person organizer', () => {
    expect(events.map((e) => e.title)).toEqual(['Intro to Python workshop', 'Cloud security talk']);
    expect(events.map((e) => e.organiser)).toEqual(['Cape Coders', 'luma']);
    expect(JSON.stringify(events)).not.toMatch(/Sample Person|Placeholder Host/);
  });
  it('parses price', () => {
    expect(events.map((e) => e.price)).toEqual(['R280', 'free']);
  });
});

describe('price and kind rules', () => {
  const offer = (...p: number[]) => ({ offers: p.map((price) => ({ price, priceCurrency: 'ZAR' })) });
  it('prices', () => {
    expect(priceOf({ isAccessibleForFree: true })).toBe('free');
    expect(priceOf(offer(0, 100))).toBe('free');
    expect(priceOf(offer(280))).toBe('R280');
    expect(priceOf(offer(250, 100))).toBe('R100-R250');
    expect(priceOf({ offers: { price: 10, priceCurrency: 'USD' } })).toBeUndefined();
    expect(priceOf({})).toBeUndefined();
  });
  it.each([
    ['Cape Town Hackathon', 'hackathon'], ['AI Challenge', 'competition'], ['Data Olympiad', 'competition'],
    ['Python Bootcamp', 'workshop'], ['Tech Summit', 'conference'], ['Science Expo', 'expo'],
    ['Physics Lecture', 'talk'], ['Engineering Open Day', 'open-day'], ['Python User Group', 'meetup'],
  ])('%s -> %s', (name, kind) => {
    expect(toEvent({ ...base, name }, 'meetup')?.kind).toBe(kind);
  });
  it('blocks lifestyle titles', () => {
    expect(toEvent({ ...base, name: 'Singles tech mixer' }, 'x')).toBeNull();
    expect(toEvent({ ...base, name: 'Gala evening' }, 'x')).toBeNull();
  });
});
