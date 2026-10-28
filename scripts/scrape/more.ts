// @ts-ignore no @types/node in this project
import { readFileSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { findCity, findProvince } from '../../src/lib/places';
import type { Event } from '../../src/lib/events';
import { get, jsonLdSource } from './jsonld';
import { isHttpUrl } from './pipeline';
import type { Source } from './types';

const MLH_URL = 'https://mlh.io/seasons/2027/events';

/** MLH season page: one `.event-wrapper` per event; keeps digital-only and South African events. */
export function mlhEvents(html: string): Event[] {
  const $ = cheerio.load(html);
  const out: Event[] = [];
  $('.event-wrapper').each((_, el) => {
    try {
      const w = $(el);
      const title = w.find('.event-name').first().text().trim();
      const url = w.find('a.event-link').first().attr('href')?.trim() ?? '';
      const start = w.find('[itemprop="startDate"]').first().attr('content')?.trim() ?? '';
      const end = w.find('[itemprop="endDate"]').first().attr('content')?.trim() || start;
      if (!title || !start || !isHttpUrl(url)) return;
      const notes = w.find('.event-hybrid-notes').text().toLowerCase();
      const parts = w.find('.event-location').text().split(',').map((s) => s.trim()).filter(Boolean);
      const online = /digital/.test(notes);
      const city = parts.map((p) => findCity(p)).find(Boolean);
      const province = city?.province ?? parts.map((p) => findProvince(p)).find(Boolean);
      const inSA = !!(city || province) || parts.some((p) => /south africa/i.test(p));
      if (!online && !inSA) return;
      const slug = new URL(url).hostname.replace(/^www\./, '').replace(/\W+/g, '-');
      out.push({
        id: `mlh-${slug}-${start}`,
        title,
        organiser: 'Major League Hacking',
        kind: 'hackathon',
        mode: online ? 'online' : 'in-person',
        country: online ? null : 'ZA',
        ...(online ? {} : { province: province ?? null, city: city?.name ?? null }),
        start,
        end,
        url,
        tags: [],
        source: 'mlh',
        verified: false,
        dates_estimated: false,
      });
    } catch {
      // one malformed card must not drop the rest
    }
  });
  return out;
}

export const mlh: Source = {
  name: 'mlh',
  fetch: async () => [await get(MLH_URL)],
  parse: (raw) => (raw as string[]).flatMap(mlhEvents),
};

// Zindi hosts only data-science competitions, so every JSON-LD event on it counts.
// shortcut: Zindi/dev.events pages are assumed to carry JSON-LD (unchecked live); upgrade if a run keeps 0.
export const zindi = jsonLdSource({ name: 'zindi', searchUrls: ['https://zindi.africa/competitions'], always: true });

export const devEvents = jsonLdSource({ name: 'dev.events', searchUrls: ['https://dev.events/AF'] });

/** Page URLs from `data/sources.json` (`{ "sites": [{ "name", "url" }] }`); bad entries are ignored. */
export function sourceUrls(file = 'data/sources.json'): string[] {
  const { sites } = JSON.parse(readFileSync(file, 'utf8')) as { sites?: { url?: unknown }[] };
  return (sites ?? []).map((s) => s.url).filter((u): u is string => typeof u === 'string' && isHttpUrl(u));
}

export const sites = jsonLdSource({ name: 'sites', searchUrls: [], urls: () => sourceUrls() });
