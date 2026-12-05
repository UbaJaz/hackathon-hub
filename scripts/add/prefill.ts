import * as cheerio from 'cheerio';
import { todayInSA } from '../../src/lib/dates';
import type { Event } from '../../src/lib/events';
import { jsonLdEvents, toEvent } from '../scrape/jsonld';
import { acceptEvent, answer, type Accepted, type Draft } from '../review/convert';

export const DEFAULTS: Draft = { country: 'ZA', province: 'Western Cape', city: 'Cape Town', mode: 'in-person', kind: 'meetup', audience: 'university', price: 'free', source: 'add' };
// Asked in this order; repeat_* last so a one-off event is three Enter presses.
export const ADD_FIELDS = ['title', 'organiser', 'kind', 'mode', 'city', 'venue', 'start', 'end', 'url', 'price', 'audience', 'repeat_day', 'repeat_time', 'repeat_until'];

const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Draft fields found on a page: its JSON-LD Event, else og: tags. Cape Town / university / free fill the gaps. */
export function prefillFromHtml(html: string, url: string): Draft {
  const $ = cheerio.load(html);
  const og = (p: string) => s($(`meta[property="og:${p}"]`).attr('content'));
  const raw = jsonLdEvents(html)[0];
  const d: Draft = { ...DEFAULTS, url };
  if (raw) {
    // always=true: the owner chose this page, so no hackathon keyword is needed. null = not in SA; keep the raw fields.
    const e = toEvent({ ...raw, url: s(raw.url) || url }, 'add', true);
    const org = Array.isArray(raw.organizer) ? raw.organizer[0] : raw.organizer;
    const loc = Array.isArray(raw.location) ? raw.location[0] : raw.location;
    Object.assign(d, e
      ? { title: e.title, organiser: e.organiser === 'add' ? '' : e.organiser, mode: e.mode, province: e.province ?? '', city: e.city ?? '', venue: e.venue ?? '', start: e.start, end: e.end }
      : { title: s(raw.name), organiser: s(org?.name), venue: s(loc?.name), start: s(raw.startDate), end: s(raw.endDate), city: '', province: '', country: '' });
    if (e) d.country = e.country ?? ''; // '' becomes null in buildEvent
    if (e?.mode === 'online') Object.assign(d, { province: '', city: '' });
  }
  d.title ||= og('title');
  d.organiser ||= og('site_name');
  return d;
}

/**
 * Asks each field with the draft's value as the default ('-' clears), then validates and adds the event
 * (verified) to `events`. Mutates `d`, so a caller can retry after a validation error. Throws the validateEvent message.
 */
export async function addEvent(
  events: Event[],
  d: Draft,
  ask: (field: string, def: string) => Promise<string>,
  today = todayInSA(),
): Promise<{ result: Accepted; event: Event }> {
  for (const f of ADD_FIELDS) d[f] = answer(await ask(f, d[f] ?? ''), d[f] ?? '');
  d.end ||= d.start;
  return acceptEvent(events, d, today);
}
