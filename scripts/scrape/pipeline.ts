import { validateEvent } from '../../src/lib/events';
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

const normTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Same start day and equal (or one contained in the other) normalised titles. */
export function sameEvent(a: Event, b: Event): boolean {
  if (normaliseUrl(a.url) === normaliseUrl(b.url)) return true;
  if (a.start.slice(0, 10) !== b.start.slice(0, 10)) return false;
  const [x, y] = [normTitle(a.title), normTitle(b.title)];
  return x === y || (Math.min(x.length, y.length) >= 8 && (x.includes(y) || y.includes(x)));
}

/** Trims text, lowercases and dedupes tags, then validates (throws on a bad event). */
export function normalise(e: Event): Event {
  const tags = [...new Set(e.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  return validateEvent({ ...e, title: e.title.trim(), organiser: e.organiser.trim(), url: e.url.trim(), tags });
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
    const i = events.findIndex((e) => e.id === s.id || sameEvent(e, s));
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
