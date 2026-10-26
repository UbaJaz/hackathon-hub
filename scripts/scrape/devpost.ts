import { findCity, findProvince } from '../../src/lib/places';
import type { Event } from '../../src/lib/events';
import type { Source } from './types';

const API = 'https://devpost.com/api/hackathons?status[]=upcoming&status[]=open';
const MAX_PAGES = 10;

// ISO code by lowercase country name, Africa only (anything else is dropped).
const AFRICA: Record<string, string> = {
  'south africa': 'ZA', nigeria: 'NG', kenya: 'KE', ghana: 'GH', egypt: 'EG', morocco: 'MA', tunisia: 'TN',
  algeria: 'DZ', ethiopia: 'ET', tanzania: 'TZ', uganda: 'UG', rwanda: 'RW', zambia: 'ZM', zimbabwe: 'ZW',
  botswana: 'BW', namibia: 'NA', mozambique: 'MZ', senegal: 'SN', "côte d'ivoire": 'CI', "cote d'ivoire": 'CI',
  cameroon: 'CM', angola: 'AO', mauritius: 'MU', malawi: 'MW', lesotho: 'LS', eswatini: 'SZ', sudan: 'SD',
  'dr congo': 'CD', 'democratic republic of the congo': 'CD', madagascar: 'MG', libya: 'LY',
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "Oct 16 - Nov 10, 2026", "Oct 16 - 20, 2026", "Dec 30, 2026 - Jan 15, 2027" or "Oct 29, 2026" -> ISO dates. */
export function parsePeriod(s: string): { start: string; end: string } | null {
  const part = (p: string) => {
    const m = /^(?:([A-Za-z]{3})[a-z]*\.?\s+)?(\d{1,2})(?:,\s*(\d{4}))?$/.exec(p.trim());
    return m && { month: m[1] ? MONTHS.indexOf(m[1].toLowerCase()) : -1, day: +m[2], year: m[3] ? +m[3] : 0 };
  };
  const [a, b] = s.split(/\s*[-–]\s*/).map(part);
  const last = b ?? a;
  if (!a || !last || !last.year || a.month < 0) return null;
  const endMonth = last.month >= 0 ? last.month : a.month;
  const startYear = a.year || (a.month > endMonth ? last.year - 1 : last.year);
  return {
    start: `${startYear}-${pad(a.month + 1)}-${pad(a.day)}`,
    end: `${last.year}-${pad(endMonth + 1)}-${pad(last.day)}`,
  };
}

/** Where is it? 'online', an African place, or null for everything else (dropped). */
function where(location: string): Pick<Event, 'mode' | 'country' | 'province' | 'city'> | null {
  if (/^online$/i.test(location.trim())) return { mode: 'online', country: null };
  const parts = location.split(',').map((p) => p.trim());
  const country = AFRICA[parts[parts.length - 1].toLowerCase()];
  if (!country) return null;
  const city = findCity(parts[0]);
  return {
    mode: 'in-person',
    country,
    province: city?.province ?? findProvince(parts[0]) ?? null,
    city: city?.name ?? null,
  };
}

const text = (html: unknown) => String(html ?? '').replace(/<[^>]*>/g, '').trim();

export function parse(raw: unknown[]): Event[] {
  const out: Event[] = [];
  for (const r of raw) {
    const h = r as Record<string, any>;
    const period = typeof h?.submission_period_dates === 'string' ? parsePeriod(h.submission_period_dates) : null;
    const place = where(String(h?.displayed_location?.location ?? ''));
    if (!period || !place || !h.title || !/^https?:\/\//.test(h.url ?? '')) continue;
    const prize = text(h.prize_amount);
    const slug = new URL(h.url).hostname.split('.')[0];
    out.push({
      id: `devpost-${slug}`,
      title: String(h.title),
      organiser: String(h.organization_name || 'Devpost'),
      kind: 'hackathon',
      ...place,
      ...period,
      url: h.url,
      tags: (h.themes ?? []).map((t: { name?: string }) => String(t?.name ?? '').toLowerCase().replace(/\s+/g, '-')),
      ...(prize && prize !== '$0' ? { prize } : {}),
      source: 'devpost.com',
      verified: false,
      dates_estimated: false,
    });
  }
  return out;
}

export const devpost: Source = {
  name: 'devpost',
  async fetch() {
    const items: unknown[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await fetch(`${API}&page=${page}`, { headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(`devpost: HTTP ${res.status}`);
      const body = (await res.json()) as { hackathons?: unknown[] };
      if (!body.hackathons?.length) break;
      items.push(...body.hackathons);
    }
    return items;
  },
  parse,
};
