import { findCity, findProvince } from '../../src/lib/places';
import type { Event } from '../../src/lib/events';
import { isHttpUrl } from './pipeline';
import type { Source } from './types';

const API = 'https://devpost.com/api/hackathons?status[]=upcoming&status[]=open';
const MAX_PAGES = 60; // safety cap; normally we stop at meta.total_count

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

const SA_NAMES = new Set(['south africa', 'republic of south africa', 'rsa', 'za']);

/** Where is it? 'online', a South African place, or null for everything else (dropped). */
function where(location: string): Pick<Event, 'mode' | 'country' | 'province' | 'city'> | null {
  if (/^online$/i.test(location.trim())) return { mode: 'online', country: null };
  const parts = location.split(',').map((p) => p.trim()).filter(Boolean);
  const city = parts.map((p) => findCity(p)).find(Boolean);
  const province = parts.map((p) => findProvince(p)).find(Boolean);
  const last = parts[parts.length - 1] ?? '';
  // A known SA city/province with no country means ZA, but an unknown trailing part (a country) does not.
  const inSA = parts.some((p) => SA_NAMES.has(p.toLowerCase())) ||
    ((city || province) && (findCity(last) || findProvince(last)));
  if (!inSA) return null;
  return { mode: 'in-person', country: 'ZA', province: city?.province ?? province ?? null, city: city?.name ?? null };
}

const text = (html: unknown) => String(html ?? '').replace(/<[^>]*>/g, '').trim();

export function parse(raw: unknown[]): Event[] {
  const out: Event[] = [];
  for (const r of raw) {
    try {
      const h = r as Record<string, any>;
      const period = typeof h?.submission_period_dates === 'string' ? parsePeriod(h.submission_period_dates) : null;
      const place = where(String(h?.displayed_location?.location ?? ''));
      if (h.invite_only || !period || !place || !h.title || typeof h.url !== 'string' || !isHttpUrl(h.url)) continue;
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
        ...(/[1-9]/.test(prize) ? { prize } : {}),
        source: 'devpost.com',
        verified: false,
        dates_estimated: false,
      });
    } catch {
      // one malformed item must not fail the whole source
    }
  }
  return out;
}

export const devpost: Source = {
  name: 'devpost',
  async fetch() {
    const items: unknown[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await fetch(`${API}&page=${page}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`devpost: HTTP ${res.status}`);
      const body = (await res.json()) as { hackathons?: unknown[]; meta?: { total_count?: number } };
      if (!body.hackathons?.length) break;
      items.push(...body.hackathons);
      if (items.length >= (body.meta?.total_count ?? Infinity)) break;
    }
    return items;
  },
  parse,
};
