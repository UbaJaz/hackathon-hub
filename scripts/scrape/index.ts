import { readFileSync, writeFileSync } from 'node:fs';
import type { Event } from '../../src/lib/events';
import { devpost } from './devpost';
import { eventbrite, luma } from './jsonld';
import { devEvents, mlh, sites, zindi } from './more';
import { toMs, todayInSA } from '../../src/lib/dates';
import { WINDOW_END } from '../../src/lib/view';
import { dedupe, inWindow, merge, normalise, normaliseTags, prune } from './pipeline';
import type { Source } from './types';

const SOURCES: Source[] = [devpost, luma, eventbrite, mlh, zindi, devEvents, sites];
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
        events.push(normalise(e));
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
console.log(`window: ${scraped.length - current.length} scraped events ended or start after ${WINDOW_END}`);
const existing = prune(file.events, today).map((e) => ({ ...e, tags: normaliseTags(e.tags) }));
console.log(`prune: ${file.events.length - existing.length} stale scraped entries removed`);

const { events, added, updated, skipped } = merge(existing, dedupe(current));
events.sort((a, b) => toMs(a.start, a.timezone) - toMs(b.start, b.timezone));
console.log(`merge: ${added} added, ${updated} updated, ${skipped} duplicates skipped, ${events.length} total`);

// Keep the one-event-per-line layout so diffs stay readable, and any other top-level keys.
const { _note, events: _old, ...rest } = file as Record<string, unknown>;
const body = events.map((e) => `    ${JSON.stringify(e)}`).join(',\n');
const render = (r: Record<string, unknown>) => {
  const lines = [`  "_note": ${JSON.stringify(_note)}`, ...Object.entries(r).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)];
  return `{\n${lines.join(',\n')},\n  "events": [\n${body}\n  ]\n}\n`;
};
// `updated` (shown in the site footer) only moves when the data actually changed.
let out = render(rest);
if (out !== readFileSync(FILE, 'utf8')) out = render({ ...rest, updated: today });
if (out !== readFileSync(FILE, 'utf8')) {
  writeFileSync(FILE, out);
  console.log(`wrote ${FILE}`);
}
