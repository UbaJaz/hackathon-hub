import { validateEvent } from '../../src/lib/events';
import { todayInSA, toMs } from '../../src/lib/dates';
import { windowEnd } from '../../src/lib/view';
import type { Event } from '../../src/lib/events';

/** Lowercase host without www, no query/hash/trailing slash, so equal pages compare equal. */
export function normaliseUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

/** True for an absolute http(s) URL that `new URL` accepts (`https:// example.com` is not one). */
export function isHttpUrl(url: string): boolean {
  return URL.canParse(url) && /^https?:$/.test(new URL(url).protocol);
}

const normTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Years and generic words don't tell two events apart; the rest of the title must match exactly.
const titleKey = (t: string) =>
  normTitle(t.replace(/\b(19|20)\d\d\b/g, ' ').replace(/\b(hackathon|hack|challenge|competition|the)\b/gi, ' '))
    .replace(/\s+/g, ' ') || normTitle(t);

const startDay = (e: Event) => todayInSA(new Date(toMs(e.start, e.timezone)));

/** Same URL, or same SAST start day + mode + country + title (ignoring years and generic words). */
export function sameEvent(a: Event, b: Event): boolean {
  if (normaliseUrl(a.url) === normaliseUrl(b.url)) return true;
  return startDay(a) === startDay(b) && a.mode === b.mode && a.country === b.country &&
    titleKey(a.title) === titleKey(b.title);
}

const TAG_MAP: Record<string, string> = {
  'machine-learning/ai': 'ai', 'machine-learning': 'ai', beginner: 'beginner-friendly',
  'e-commerce/retail': 'ecommerce', 'low/no-code': 'no-code', 'ar/vr': 'ar-vr',
};

/** Lowercases, trims, maps known variants to one tag and dedupes. */
export function normaliseTags(tags: string[]): string[] {
  const lower = tags.map((t) => t.trim().toLowerCase()).filter(Boolean);
  return [...new Set(lower.map((t) => TAG_MAP[t] ?? t))];
}

/** Trims text, normalises tags, then validates (throws on a bad event). */
export function normalise(e: Event): Event {
  return validateEvent({ ...e, title: e.title.trim(), organiser: e.organiser.trim(), url: e.url.trim(), tags: normaliseTags(e.tags) });
}

/** Sources written by the scrapers (the hand-made seed uses other `source` strings). */
export const SCRAPER_SOURCES = new Set(['devpost.com', 'luma', 'meetup', 'eventbrite', 'mlh', 'zindi', 'dev.events', 'sites']);

/** Not over yet (SAST) and starting by the rolling window end (one year after `today`). */
export function inWindow(e: Event, today: string): boolean {
  return startDay(e) <= windowEnd(today) && todayInSA(new Date(toMs(e.end, e.timezone, true))) >= today;
}

/** Drops unverified scraper entries that have ended or fall outside the window. */
export function prune(events: Event[], today: string): Event[] {
  return events.filter((e) => e.verified || !SCRAPER_SOURCES.has(e.source) || inWindow(e, today));
}

/** Keeps the first of each group of duplicates. */
export function dedupe(events: Event[]): Event[] {
  const out: Event[] = [];
  for (const e of events) if (!out.some((o) => o.id === e.id || sameEvent(o, e))) out.push(e);
  return out;
}

export interface MergeResult {
  events: Event[];
  added: number;
  updated: number;
  skipped: number;
}

/**
 * Adds scraped events to the existing list. A verified entry is never touched;
 * an unverified one is refreshed only by a scraped event with the same id.
 * Any other match counts as a duplicate and is skipped.
 */
export function merge(existing: Event[], scraped: Event[]): MergeResult {
  const events = [...existing];
  let added = 0, updated = 0, skipped = 0;
  for (const s of dedupe(scraped)) {
    let i = events.findIndex((e) => e.id === s.id);
    if (i < 0) i = events.findIndex((e) => sameEvent(e, s));
    if (i < 0) {
      events.push(s);
      added++;
    } else if (!events[i].verified && events[i].id === s.id) {
      if (JSON.stringify(events[i]) !== JSON.stringify(s)) updated++;
      events[i] = s;
    } else skipped++;
  }
  return { events, added, updated, skipped };
}
