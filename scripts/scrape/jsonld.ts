import * as cheerio from 'cheerio';
import { findCity, findProvince } from '../../src/lib/places';
import type { Event } from '../../src/lib/events';
import { isHttpUrl } from './pipeline';
import type { Source } from './types';

type Json = Record<string, any>;

const HACK = /hackathon|hackfest|datathon|codeathon|code jam|game jam/i;
const COMP = /competition|challenge|contest|olympiad/i;
const TECH = /\b(ai|artificial intelligence|machine learning|ml|data|developers?|software|coding|code|programming|python|javascript|wordpress|cloud|devops|cyber\w*|security|robotics|engineering|science|astronomy|physics|maths?|stem|startups?|tech|hackathon)\b/i;
const LIFESTYLE = /\b(dating|singles|hike|walk|meditation|yoga|party|disco|wine|rugby|padel|volleyball|braai)\b/i;
// A description that merely says "competition" must not make a wine tasting relevant, so the
// lifestyle blocklist applies to the title; a description saying "hackathon" still counts.
const relevant = (title: string, description: string) =>
  !LIFESTYLE.test(title) && (HACK.test(title) || HACK.test(description) || TECH.test(title) || TECH.test(description));
const kindOf = (t: string): Event['kind'] =>
  HACK.test(t) ? 'hackathon' : COMP.test(t) ? 'competition' : /workshop|bootcamp|masterclass/i.test(t) ? 'workshop'
  : /conference|summit/i.test(t) ? 'conference' : /\b(expo|fair|exhibition)\b/i.test(t) ? 'expo'
  : /\b(talk|lecture|webinar|panel)\b/i.test(t) ? 'talk' : /open day/i.test(t) ? 'open-day' : 'meetup';
/** 'free', 'R280', 'R100-R250', or undefined when the offers say nothing usable. */
export function priceOf(o: Json): string | undefined {
  const offers = arr(o.offers);
  const prices = offers.filter((x) => x && String(x.priceCurrency ?? 'ZAR').toUpperCase() === 'ZAR').map((x) => Number(x.price)).filter((n) => !Number.isNaN(n));
  if (o.isAccessibleForFree === true || prices.includes(0)) return 'free';
  const paid = prices.filter((n) => n > 0);
  if (!paid.length) return undefined;
  const [lo, hi] = [Math.min(...paid), Math.max(...paid)];
  return lo === hi ? `R${lo}` : `R${lo}-R${hi}`;
}
const SA_QUERIES = ['South Africa', 'Johannesburg', 'Cape Town', 'Durban', 'Pretoria'];

const arr = (v: unknown): any[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Every schema.org Event found in the page's JSON-LD (handles @graph, arrays and ItemList wrappers). */
export function jsonLdEvents(html: string): Json[] {
  const found: Json[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const o = node as Json;
    if (arr(o['@type']).some((t) => /Event$/.test(String(t)))) found.push(o);
    walk(o['@graph']);
    walk(o.itemListElement);
    walk(o.item);
    walk(o.mainEntity);
    walk(o.subEvent);
  };
  const $ = cheerio.load(html);
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      walk(JSON.parse($(el).text()));
    } catch {
      // a broken block must not hide the others
    }
  });
  return found;
}

const isZaName = (s: string) => ['za', 'rsa', 'south africa', 'republic of south africa'].includes(s.trim().toLowerCase());

const countryCode = (c: unknown): string => {
  const s = str(typeof c === 'object' && c ? (c as Json).name : c);
  return isZaName(s) ? 'ZA' : s.toUpperCase();
};

/** South African place details from a schema.org Place (object or plain string), or null if it is not in SA. */
function saPlace(p: unknown) {
  const place: Json = p && typeof p === 'object' ? (p as Json) : {};
  const a = place.address;
  const addr: Json = a && typeof a === 'object' ? a : {};
  const text = typeof a === 'string' ? a : typeof p === 'string' ? p : '';
  const parts = [str(addr.addressLocality), str(addr.addressRegion), ...text.split(',').map((s) => s.trim())].filter(Boolean);
  const country = countryCode(addr.addressCountry);
  if (country && country !== 'ZA') return null;
  const city = parts.map((s) => findCity(s)).find(Boolean);
  const province = city?.province ?? parts.map((s) => findProvince(s)).find(Boolean);
  if (!(country || parts.some(isZaName) || city || province)) return null;
  return { province: province ?? null, city: city?.name ?? null, venue: str(place.name) };
}

/** Maps one JSON-LD Event to our Event, or null if it is irrelevant, outside SA/online, or incomplete. */
/** `scoped`: the search was limited to Cape Town, so online events there count as South African. */
export function toEvent(o: Json, source: string, always = false, scoped = false): Event | null {
  const title = str(o.name);
  const url = str(o.url);
  const start = str(o.startDate);
  // `always`: the whole site is competitions (e.g. Zindi), so titles need no keyword.
  if (!title || !isHttpUrl(url) || !start || !(always || relevant(title, str(o.description)))) return null;

  const places = arr(o.location);
  const isVirtual = (p: any) => /VirtualLocation/.test(String(p?.['@type']));
  const physical = places.filter((p) => p && !isVirtual(p));
  const hasVirtual = places.some(isVirtual);
  // eventAttendanceMode is the publisher's own statement, so it wins over the shape of `location`.
  const attendance = str(o.eventAttendanceMode);
  const mode: Event['mode'] = /OnlineEventAttendanceMode/.test(attendance) ? 'online'
    : /Mixed/.test(attendance) ? 'hybrid'
    : /Offline/.test(attendance) ? 'in-person'
    : hasVirtual ? (physical.length ? 'hybrid' : 'online') : 'in-person';

  let place: Pick<Event, 'mode' | 'country' | 'province' | 'city' | 'venue'>;
  if (mode === 'online') {
    place = { mode, country: scoped ? 'ZA' : null };
  } else {
    const found = physical.map(saPlace).find(Boolean);
    if (!found) return null;
    const { venue, ...where } = found;
    place = { mode, country: 'ZA', ...where, ...(venue ? { venue } : {}) };
  }

  // Luma lists hosts as Person: never store people's names.
  const organiser = str(arr(o.organizer).find((x) => x && !arr(x['@type']).includes('Person'))?.name) || source;
  const price = priceOf(o);
  // hostname + path, so the same last segment on two sites (wits.ac.za/events/hackathon/, up.ac.za/...) stays distinct
  const u = new URL(url);
  const slug = `${u.hostname.replace(/^www\./, '')}${u.pathname}`.toLowerCase().replace(/\W+/g, '-').replace(/^-+|-+$/g, '') || title.toLowerCase().replace(/\W+/g, '-');
  const end = str(o.endDate) || start;
  const offsetless = (s: string) => /T\d\d:\d\d(:\d\d)?$/.test(s);
  return {
    id: `${source}-${slug}`,
    title,
    organiser,
    kind: kindOf(title),
    ...place,
    start,
    end,
    // Offset-less times from an SA listing are SAST wall time.
    ...(place.country === 'ZA' && (offsetless(start) || offsetless(end)) ? { timezone: 'Africa/Johannesburg' } : {}),
    audience: ['university', 'professional'],
    ...(price ? { price } : {}),
    url,
    tags: arr(o.keywords).flatMap((k) => String(k).split(',')).map((k) => k.trim().toLowerCase()).filter(Boolean),
    source,
    verified: false,
    dates_estimated: false,
  };
}

export function eventsFromHtml(html: string, source: string, always = false, scoped = false): Event[] {
  return jsonLdEvents(html).flatMap((o) => {
    try {
      return toEvent(o, source, always, scoped) ?? [];
    } catch {
      return []; // one malformed item must not fail the whole page
    }
  });
}

/** Event-page links on a search page that match `linkPattern` (absolute URLs, no duplicates). */
export function eventLinks(html: string, base: string, linkPattern: RegExp): string[] {
  const $ = cheerio.load(html);
  const urls = new Set<string>();
  $('a[href]').each((_, a) => {
    try {
      const u = new URL($(a).attr('href')!, base);
      if (u.origin === new URL(base).origin && linkPattern.test(u.pathname)) urls.add(`${u.origin}${u.pathname}`);
    } catch {
      // ignore malformed hrefs
    }
  });
  return [...urls];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { accept: 'text/html', 'user-agent': 'hackathon-hub-scraper (student project)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

interface SiteOptions {
  name: string;
  searchUrls: string[];
  /** If set, event pages linked from search pages are fetched too (for sites whose search pages carry no JSON-LD). */
  linkPattern?: RegExp;
  maxPages?: number;
  /** Skip the hackathon/competition relevance test (every event on these pages is relevant). */
  always?: boolean;
  /** The search pages are limited to Cape Town, so online events get country ZA. */
  scoped?: boolean;
  /** Reads the page URLs when fetching, instead of fixing them up front (data-driven sources). */
  urls?: () => string[];
}

/** A source whose raw items are HTML pages (search pages plus linked event pages). */
export function jsonLdSource({ name, searchUrls, linkPattern, maxPages = 25, always, scoped, urls }: SiteOptions): Source {
  return {
    name,
    async fetch() {
      searchUrls = urls ? urls() : searchUrls;
      const pages: string[] = [];
      const seen = new Set<string>();
      for (const url of searchUrls) {
        try {
          const html = await get(url);
          pages.push(html);
          if (linkPattern) {
            for (const link of eventLinks(html, url, linkPattern)) {
              if (seen.has(link) || seen.size >= maxPages) continue;
              seen.add(link);
              await sleep(1000);
              try {
                pages.push(await get(link));
              } catch (err) {
                console.warn(`  ${name}: ${(err as Error).message}`);
              }
            }
          }
        } catch (err) {
          console.warn(`  ${name}: ${(err as Error).message}`);
        }
        await sleep(1000);
      }
      if (!pages.length) throw new Error(`${name}: no pages could be fetched`);
      return pages;
    },
    parse: (raw) => (raw as string[]).flatMap((html) => eventsFromHtml(html, name, always, scoped)),
  };
}

export const eventbrite = jsonLdSource({
  name: 'eventbrite',
  searchUrls: SA_QUERIES.map((q) => {
    const slug = q === 'South Africa' ? 'south-africa' : `south-africa--${q.toLowerCase().replace(/\s+/g, '-')}`;
    return `https://www.eventbrite.com/d/${slug}/hackathon/`;
  }),
});

/** Single-segment Luma event paths; site pages and the city pages themselves are excluded. */
export const LUMA_LINK = /^\/(?!(?:discover|explore|signin|search|home|calendars|pricing|help|capetown|joburg)$)[a-z0-9][a-z0-9-]{3,}$/i;

// Luma's search is client-rendered (404 for crawlers); the city pages serve a JSON-LD ItemList of popular events.
export const luma = jsonLdSource({
  name: 'luma',
  searchUrls: ['https://luma.com/capetown'],
  linkPattern: LUMA_LINK,
});

// Meetup's Technology category for Cape Town; the page serves schema.org Event JSON-LD.
export const meetup = jsonLdSource({
  name: 'meetup',
  searchUrls: ['https://www.meetup.com/find/?location=za--Cape%20Town&source=EVENTS&categoryId=546'],
  scoped: true,
});
