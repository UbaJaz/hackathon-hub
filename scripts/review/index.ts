// Hand-run: `npm run review`. Lists queued LinkedIn candidates and website submissions;
// accept converts one to a verified Event in data/events.json, reject marks it rejected.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import type { Event } from '../../src/lib/events';
import { addEvent, buildEvent, draftFrom, isPending, type Draft, type Queued } from './convert';

const EVENTS = 'data/events.json';
const QUEUES = [
  { file: 'data/review/linkedin.json', key: 'candidates', from: 'linkedin' as const },
  { file: 'data/review/submissions.json', key: 'submissions', from: 'submission' as const },
];
const FIELDS = ['title', 'organiser', 'kind', 'mode', 'country', 'province', 'city', 'start', 'end', 'url'];

const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async (q: string, def = '') => ((await rl.question(def ? `${q} [${def}]: ` : `${q}: `)).trim() || def);

const eventsFile = JSON.parse(readFileSync(EVENTS, 'utf8')) as { events: Event[] };
let eventsChanged = false;
let pending = 0;

for (const q of QUEUES) {
  if (!existsSync(q.file)) continue;
  const data = JSON.parse(readFileSync(q.file, 'utf8')) as Record<string, Queued[]>;
  const items = data[q.key] ?? [];
  const todo = items.filter(isPending);
  let queueChanged = false;
  let quit = false;
  for (const [i, item] of todo.entries()) {
    const draft = draftFrom(item, q.from);
    console.log(`\n--- ${q.from} ${i + 1}/${todo.length} ---`);
    if (typeof item.text === 'string') console.log(item.text.slice(0, 500));
    console.log(draft);
    const choice = (await ask('[a]ccept / [r]eject / [s]kip / [q]uit', 's')).toLowerCase();
    if (choice === 'q') {
      quit = true;
      break;
    }
    if (choice === 'r') {
      item.status = 'rejected';
      queueChanged = true;
    } else if (choice === 'a') {
      const d: Draft = { ...draft };
      for (;;) {
        for (const f of FIELDS) d[f] = await ask(f, d[f] ?? '');
        try {
          const ev = buildEvent(d);
          if (!addEvent(eventsFile.events, ev)) console.log('Already in events.json (same id or URL); marking accepted.');
          else eventsChanged = true;
          item.status = 'accepted';
          queueChanged = true;
          break;
        } catch (err) {
          console.log(`${(err as Error).message}`);
          if ((await ask('fix and retry? (y/n)', 'y')).toLowerCase() !== 'y') break;
        }
      }
    }
  }
  pending += items.filter(isPending).length;
  if (queueChanged) writeFileSync(q.file, JSON.stringify(data, null, 2) + '\n');
  if (quit) break;
}

if (eventsChanged) {
  // Same one-event-per-line layout as the scraper.
  const { _note, events, ...rest } = eventsFile as unknown as Record<string, unknown>;
  const lines = [`  "_note": ${JSON.stringify(_note)}`, ...Object.entries(rest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)];
  const body = (events as Event[]).map((e) => `    ${JSON.stringify(e)}`).join(',\n');
  writeFileSync(EVENTS, `{\n${lines.join(',\n')},\n  "events": [\n${body}\n  ]\n}\n`);
  console.log('wrote data/events.json (run npm run scrape later to re-sort)');
}
console.log(`${pending} item(s) still pending`);
rl.close();
