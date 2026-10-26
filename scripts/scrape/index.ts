import { readFileSync, writeFileSync } from 'node:fs';
import type { Event } from '../../src/lib/events';
import { devpost } from './devpost';
import { eventbrite, luma } from './jsonld';
import { dedupe, merge, normalise } from './pipeline';
import type { Source } from './types';

const SOURCES: Source[] = [devpost, luma, eventbrite];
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

const { events, added, updated, skipped } = merge(file.events, dedupe(scraped));
console.log(`merge: ${added} added, ${updated} updated, ${skipped} duplicates skipped, ${events.length} total`);

if (added || updated) {
  // Keep the one-event-per-line layout so diffs stay readable.
  const body = events.map((e) => `    ${JSON.stringify(e)}`).join(',\n');
  writeFileSync(FILE, `{\n  "_note": ${JSON.stringify((file as any)._note)},\n  "events": [\n${body}\n  ]\n}\n`);
  console.log(`wrote ${FILE}`);
}
