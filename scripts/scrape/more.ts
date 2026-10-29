// @ts-ignore no @types/node in this project
import { readFileSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { findCity, findProvince } from '../../src/lib/places';
import type { Event } from '../../src/lib/events';
import { get, jsonLdSource } from './jsonld';
import { isHttpUrl } from './pipeline';
import type { Source } from './types';

const MLH_URL = 'https://www.mlh.com/seasons/2027/events';

/**
 * South African only when the last part is 'South Africa' / 'ZA', or the parts are exactly a known
 * city plus that city's full province name. Never from a 2-letter code or a lone town name ('Durham, NC').
 */
export function mlhPlace(location: string): { city: string | null; province: string | null } | null {
  const parts = location.split(',').map((s) => s.trim()).filter(Boolean);
  const last = parts[parts.length - 1]?.toLowerCase();
  if (last === 'south africa' || last === 'za') {
    const city = parts.map((p) => findCity(p)).find(Boolean);
    return { city: city?.name ?? null, province: city?.province ?? parts.map((p) => findProvince(p)).find(Boolean) ?? null };
  }
  const city = parts.length === 2 ? findCity(parts[0]) : undefined;
  if (city && parts[1].toLowerCase() === city.province.toLowerCase()) return { city: city.name, province: city.province };
  return null;
}

/** MLH season page: the events are JSON in `<script data-page="app">` (`props.upcomingEvents`). */
export function mlhEvents(html: string): Event[] {
  const out: Event[] = [];
  let items: any[] = [];
  try {
    items = JSON.parse(cheerio.load(html)('script[data-page="app"]').first().text())?.props?.upcomingEvents ?? [];
  } catch {
    return out;
  }
  for (const e of Array.isArray(items) ? items : []) {
    try {
      const title = String(e?.name ?? '').trim();
      const start = String(e?.startsAt ?? '').trim();
      const end = String(e?.endsAt ?? '').trim() || start;
      const slug = String(e?.slug ?? '').trim();
      const url = isHttpUrl(String(e?.websiteUrl ?? '')) ? String(e.websiteUrl) : `https://www.mlh.com${e?.url ?? ''}`;
      if (!title || !start || !slug || !isHttpUrl(url)) continue;
      const base = { id: `mlh-${slug}`, title, organiser: 'Major League Hacking', kind: 'hackathon' as const, start, end, url, tags: [], source: 'mlh', verified: false, dates_estimated: false };
      if (e.formatType === 'digital') {
        out.push({ ...base, mode: 'online', country: null });
      } else if (e.formatType === 'physical' || e.formatType === 'hybrid_physical') {
        const where = mlhPlace(String(e.location ?? ''));
        if (where) out.push({ ...base, mode: e.formatType === 'physical' ? 'in-person' : 'hybrid', country: 'ZA', ...where });
      }
    } catch {
      // one malformed item must not drop the rest
    }
  }
  return out;
}

export const mlh: Source = {
  name: 'mlh',
  fetch: async () => [await get(MLH_URL)],
  parse: (raw) => (raw as string[]).flatMap(mlhEvents),
};

const ZINDI_API = 'https://api.zindi.world/v1/competitions';
const ZINDI_PAGE = 50;

/** Zindi's page is a JS app with no JSON-LD; its public API lists every competition, all of which count. */
export function zindiEvents(pages: unknown[]): Event[] {
  const out: Event[] = [];
  for (const z of pages.flatMap((p) => ((p as any)?.data ?? []) as any[])) {
    try {
      const title = String(z?.title ?? '').trim();
      const start = String(z?.start_time ?? '').trim();
      const end = String(z?.end_time ?? '').trim() || start;
      if (!title || !start || !z.id || !z.open || z.is_access_restricted || z.secret_code_required) continue;
      const reward = String(z.reward ?? '').trim();
      const org = String(z.organization ?? '');
      const za = /south africa/i.test(`${title} ${org}`) || /\bZAR\b/i.test(reward);
      out.push({
        id: `zindi-${z.id}`,
        title,
        organiser: org || 'Zindi',
        kind: z.kind === 'hackathon' ? 'hackathon' : 'competition',
        mode: 'online',
        country: za ? 'ZA' : null,
        start,
        end,
        url: `https://zindi.africa/competitions/${z.id}`,
        tags: [],
        ...(/[1-9]/.test(reward) && !/points/i.test(reward) ? { prize: reward } : {}),
        source: 'zindi',
        verified: false,
        dates_estimated: false,
      });
    } catch {
      // one malformed item must not drop the rest
    }
  }
  return out;
}

export const zindi: Source = {
  name: 'zindi',
  async fetch() {
    const pages: unknown[] = [];
    // The API is 0-indexed; page 0 holds the newest (open) competitions.
    for (let page = 0; page < 10; page++) {
      const res = await fetch(`${ZINDI_API}?page=${page}&per_page=${ZINDI_PAGE}`, {
        headers: { accept: 'application/json', 'user-agent': 'hackathon-hub-scraper (student project)' },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`zindi: HTTP ${res.status}`);
      const body = (await res.json()) as { data?: unknown[] };
      pages.push(body);
      if ((body.data?.length ?? 0) < ZINDI_PAGE) break;
    }
    return pages;
  },
  parse: zindiEvents,
};

export const devEvents = jsonLdSource({ name: 'dev.events', searchUrls: ['https://dev.events/AF'] });

/** Page URLs from `data/sources.json` (`{ "sites": [{ "name", "url" }] }`); bad entries are ignored. */
export function sourceUrls(file = 'data/sources.json'): string[] {
  const { sites } = JSON.parse(readFileSync(file, 'utf8')) as { sites?: { url?: unknown }[] };
  return (sites ?? []).map((s) => s.url).filter((u): u is string => typeof u === 'string' && isHttpUrl(u));
}

export const sites = jsonLdSource({ name: 'sites', searchUrls: [], urls: () => sourceUrls() });
