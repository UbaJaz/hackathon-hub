// Hand-run: `npm run review`. Lists queued LinkedIn candidates and website submissions;
// accept converts one to a verified Event in data/events.json, reject marks it rejected.
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { toMs, todayInSA } from '../../src/lib/dates';
import type { Event } from '../../src/lib/events';
import { readJson, saveEvents, writeJsonAtomic } from '../lib/files';
import { acceptEvent, answer, draftFrom, isPending, type Draft, type Queued } from './convert';

const EVENTS = 'data/events.json';
const QUEUES = [
  { file: 'data/review/linkedin.json', key: 'candidates', from: 'linkedin' as const },
  { file: 'data/review/submissions.json', key: 'submissions', from: 'submission' as const },
];
const FIELDS = ['title', 'organiser', 'kind', 'mode', 'country', 'province', 'city', 'venue', 'start', 'end', 'registration_closes', 'url', 'prize', 'notes'];
// Asked after the others; if piped input has ended they keep their prefilled value instead of aborting.
const EXTRA_FIELDS = ['audience', 'price', 'repeat_day', 'repeat_time', 'repeat_until'];

const rl = createInterface({ input: process.stdin, output: process.stdout });
// Read lines through the async iterator, not rl.question: piped input arrives in one chunk and question() drops lines.
const lines = rl[Symbol.asyncIterator]();
let ended = false;
const ask = async (q: string, def = '', keepOnEnd = false) => {
  if (ended && keepOnEnd) return def;
  rl.setPrompt(def ? `${q} [${def}] (- clears): ` : `${q}: `);
  rl.prompt();
  const next = await lines.next();
  ended = !!next.done;
  if (next.done && keepOnEnd) return def;
  if (next.done) {
    // Everything accepted or rejected so far is already saved.
    console.log('\ninput ended');
    process.exit(0);
  }
  return answer(next.value, def);
};

const eventsFile = readJson<{ events: Event[] }>(EVENTS, { events: [] });
let pending = 0;

for (const q of QUEUES) {
  // The queue holds LinkedIn names and post text; it is git-ignored and created on first use.
  if (!existsSync(q.file)) writeJsonAtomic(q.file, { [q.key]: [] });
  const data = readJson<Record<string, Queued[]>>(q.file, {});
  const items = data[q.key] ?? [];
  const todo = items.filter(isPending);
  let quit = false;
  for (const [i, item] of todo.entries()) {
    const draft = draftFrom(item, q.from);
    console.log(`\n--- ${q.from} ${i + 1}/${todo.length} ---`);
    if (item.past) console.log('!! flagged as past: the post looks like a result or an old date');
    if (typeof item.text === 'string') console.log(item.text.slice(0, 500));
    console.log(draft);
    const choice = (await ask('[a]ccept / [r]eject / [s]kip / [q]uit', 's')).toLowerCase();
    if (choice === 'q') {
      quit = true;
      break;
    }
    if (choice === 'r') {
      item.status = 'rejected';
      writeJsonAtomic(q.file, data);
    } else if (choice === 'a') {
      const d: Draft = { ...draft };
      for (;;) {
        for (const f of FIELDS) d[f] = await ask(f, d[f] ?? '');
        for (const f of EXTRA_FIELDS) d[f] = await ask(f, d[f] ?? '', true);
        try {
          const { result, event } = acceptEvent(eventsFile.events, d);
          if (result === 'skipped') console.log(`Already in events.json and verified (${event.id}); marking accepted.`);
          else {
            console.log(result === 'replaced' ? `Replaced the unverified entry with the verified one (${event.id}).` : `Added ${event.id}.`);
            // events.json first, queue second: a Ctrl+C in between loses nothing, the item is just asked again.
            eventsFile.events.sort((a, b) => toMs(a.start, a.timezone) - toMs(b.start, b.timezone));
            saveEvents(EVENTS, eventsFile, eventsFile.events, todayInSA());
          }
          item.status = 'accepted';
          writeJsonAtomic(q.file, data);
          break;
        } catch (err) {
          console.log(`${(err as Error).message}`);
          if ((await ask('fix and retry? (y/n)', 'y')).toLowerCase() !== 'y') break;
        }
      }
    }
  }
  pending += items.filter(isPending).length;
  if (quit) break;
}

console.log(`${pending} item(s) still pending`);
rl.close();
