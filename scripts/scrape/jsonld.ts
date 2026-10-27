import * as cheerio from 'cheerio';
import { findCity, findProvince } from '../../src/lib/places';
import type { Event } from '../../src/lib/events';
import { isHttpUrl } from './pipeline';
import type { Source } from './types';

type Json = Record<string, any>;

const RELEVANT = /hackathon|hackfest|datathon|codeathon|code jam|game jam|competition|challenge|contest|olympiad/i;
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

const countryCode = (c: unknown): string => {
  const s = str(typeof c === 'object' && c ? (c as Json).name : c).toLowerCase();
  return s === 'za' || s === 'south africa' ? 'ZA' : s.toUpperCase();
};

/** Maps one JSON-LD Event to our Event, or null if it is irrelevant, outside SA/online, or incomplete. */
export function toEvent(o: Json, source: string): Event | null {
  const title = str(o.name);
  const url = str(o.url);
  const start = str(o.startDate);
  const description = str(o.description);
  if (!title || !isHttpUrl(url) || !start || !RELEVANT.test(`${title} ${description}`)) return null;

  const places = arr(o.location);
  const virtual = places.some((p) => /VirtualLocation/.test(String(p?.['@type']))) ||
    /OnlineEventAttendanceMode/.test(str(o.eventAttendanceMode));
  const physical = places.find((p) => p && !/VirtualLocation/.test(String(p['@type'])));
  const addr: Json = physical?.address && typeof physical.address === 'object' ? physical.address : {};
  const mixed = /Mixed/.test(str(o.eventAttendanceMode)) || (virtual && !!physical);

  let place: Pick<Event, 'mode' | 'country' | 'province' | 'city' | 'venue'>;
  if (virtual && !mixed) {
    place = { mode: 'online', country: null };
  } else {
    const country = countryCode(addr.addressCountry);
    if (country !== 'ZA') return null;
    const city = findCity(str(addr.addressLocality));
    place = {
      mode: mixed ? 'hybrid' : 'in-person',
      country,
      province: city?.province ?? findProvince(str(addr.addressRegion)) ?? null,
      city: city?.name ?? null,
      ...(str(physical?.name) ? { venue: str(physical.name) } : {}),
    };
  }

  const organiser = str(arr(o.organizer)[0]?.name) || source;
  const slug = new URL(url).pathname.split('/').filter(Boolean).pop() ?? title.toLowerCase().replace(/\W+/g, '-');
  const end = str(o.endDate) || start;
  const offsetless = (s: string) => /T\d\d:\d\d(:\d\d)?$/.test(s);
  return {
    id: `${source}-${slug}`,
    title,
    organiser,
    kind: /hackathon|hackfest|datathon|codeathon|code jam|game jam/i.test(title) ? 'hackathon' : 'competition',
    ...place,
    start,
    end,
    // Offset-less times from an SA listing are SAST wall time.
    ...(place.country === 'ZA' && (offsetless(start) || offsetless(end)) ? { timezone: 'Africa/Johannesburg' } : {}),
    url,
    tags: arr(o.keywords).flatMap((k) => String(k).split(',')).map((k) => k.trim().toLowerCase()).filter(Boolean),
    source,
    verified: false,
    dates_estimated: false,
  };
}

export function eventsFromHtml(html: string, source: string): Event[] {
  return jsonLdEvents(html).flatMap((o) => {
    try {
      return toEvent(o, source) ?? [];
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
      if (linkPattern.test(u.pathname)) urls.add(`${u.origin}${u.pathname}`);
    } catch {
      // ignore malformed hrefs
    }
  });
  return [...urls];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { accept: 'text/html', 'user-agent': 'hackathon-hub-scraper (student project)' } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

interface SiteOptions {
  name: string;
  searchUrls: string[];
  /** If set, event pages linked from search pages are fetched too (for sites whose search pages carry no JSON-LD). */
  linkPattern?: RegExp;
  maxPages?: number;
}

/** A source whose raw items are HTML pages (search pages plus linked event pages). */
export function jsonLdSource({ name, searchUrls, linkPattern, maxPages = 25 }: SiteOptions): Source {
  return {
    name,
    async fetch() {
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
    parse: (raw) => (raw as string[]).flatMap((html) => eventsFromHtml(html, name)),
  };
}

export const eventbrite = jsonLdSource({
  name: 'eventbrite',
  searchUrls: SA_QUERIES.map((q) => {
    const slug = q === 'South Africa' ? 'south-africa' : `south-africa--${q.toLowerCase().replace(/\s+/g, '-')}`;
    return `https://www.eventbrite.com/d/${slug}/hackathon/`;
  }),
});

export const luma = jsonLdSource({
  name: 'luma',
  searchUrls: SA_QUERIES.map((q) => `https://lu.ma/search?q=${encodeURIComponent(`hackathon ${q}`)}`),
  linkPattern: /^\/(?!discover$|explore$|signin$|search$|home$|calendars$|pricing$|help$)[a-z0-9][a-z0-9-]{3,}$/i,
});
