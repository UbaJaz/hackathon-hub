// Hand-run: `npm run add [url]`. Prefills from the page's JSON-LD Event or og: tags, asks each field, adds a verified event.
import { createInterface } from 'node:readline/promises';
import { todayInSA, toMs } from '../../src/lib/dates';
import type { Event } from '../../src/lib/events';
import { readJson, saveEvents } from '../lib/files';
import { get } from '../scrape/jsonld';
import { DEFAULTS, addEvent, prefillFromHtml } from './prefill';

const EVENTS = 'data/events.json';
// @ts-ignore no @types/node in this project
const url: string | undefined = process.argv[2];
let draft: Record<string, string> = { ...DEFAULTS };
if (url) {
  try {
    draft = prefillFromHtml(await get(url), url);
  } catch (err) {
    console.log(`Could not prefill from ${url} (${(err as Error).message}); filling in by hand.`);
    draft.url = url;
  }
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();
const ask = async (f: string, def: string) => {
  rl.setPrompt(def ? `${f} [${def}] (- clears): ` : `${f}: `);
  rl.prompt();
  const next = await lines.next();
  if (next.done) {
    console.log('\ninput ended; nothing saved');
    // @ts-ignore no @types/node in this project
    process.exit(1);
  }
  return next.value;
};

const doc = readJson<{ events: Event[] }>(EVENTS, { events: [] });
for (;;) {
  try {
    const { result, event } = await addEvent(doc.events, draft, ask);
    if (result === 'skipped') console.log(`Already in events.json and verified (${event.id}); nothing changed.`);
    else {
      doc.events.sort((a, b) => toMs(a.start, a.timezone) - toMs(b.start, b.timezone));
      saveEvents(EVENTS, doc, doc.events, todayInSA());
      console.log(result === 'replaced' ? `Replaced the unverified entry (${event.id}).` : `Added ${event.id}.`);
    }
    break;
  } catch (err) {
    console.log((err as Error).message);
    if ((await ask('fix and retry? (y/n)', 'y')).trim().toLowerCase() === 'n') break;
  }
}
rl.close();
