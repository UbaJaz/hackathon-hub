import { readFileSync } from 'node:fs';
import type { Event } from '../../src/lib/events';
import { saveEvents } from '../lib/files';
import { devpost } from './devpost';
import { eventbrite, luma, meetup } from './jsonld';
import { devEvents, mlh, sites, zindi } from './more';
import { toMs, todayInSA } from '../../src/lib/dates';
import { windowEnd } from '../../src/lib/view';
import { dedupe, inWindow, merge, normalise, normaliseTags, prune } from './pipeline';
import type { Source } from './types';

const SOURCES: Source[] = [devpost, luma, meetup, eventbrite, mlh, zindi, devEvents, sites];
const FILE = 'data/events.json';

const file = JSON.parse(readFileSync(FILE, 'utf8')) as { events: Event[] };
const scraped: Event[] = [];

// One failing source must not stop the others.
for (const s of SOURCES) {
  try {
    const raw = await s.fetch();
    const events: Event[] = [];
    for (const e of s.parse(raw)) {
      try {
        events.push(normalise({ audience: ['university', 'professional'], ...e }));
      } catch (err) {
        console.warn(`  skipped: ${(err as Error).message}`);
      }
    }
    console.log(`${s.name}: ${raw.length} fetched, ${events.length} kept`);
    scraped.push(...events);
  } catch (err) {
    console.error(`${s.name}: FAILED - ${(err as Error).message}`);
  }
}

const today = todayInSA();
const current = scraped.filter((e) => inWindow(e, today));
console.log(`window: ${scraped.length - current.length} scraped events ended or start after ${windowEnd(todayInSA())}`);
const existing = prune(file.events, today).map((e) => ({ ...e, tags: normaliseTags(e.tags) }));
console.log(`prune: ${file.events.length - existing.length} stale scraped entries removed`);

const { events, added, updated, skipped } = merge(existing, dedupe(current));
events.sort((a, b) => toMs(a.start, a.timezone) - toMs(b.start, b.timezone));
console.log(`merge: ${added} added, ${updated} updated, ${skipped} duplicates skipped, ${events.length} total`);

// `updated` (shown in the site footer) only moves when the data actually changed.
if (saveEvents(FILE, file as Record<string, unknown>, events, today)) console.log(`wrote ${FILE}`);
