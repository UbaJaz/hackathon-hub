// Hand-run: `npm run week [YYYY-MM-DD]`. Prints the WhatsApp message and writes it to data/week.txt (git-ignored).
import { isIsoDate, todayInSA } from '../../src/lib/dates';
import { parseEvents } from '../../src/lib/events';
import { readJson, writeJsonAtomic } from '../lib/files';
import { weekMessage } from './message';

// @ts-ignore no @types/node in this project
const env = process.env;
const arg = process.argv[2];
if (arg && !isIsoDate(arg)) {
  console.error('usage: npm run week [YYYY-MM-DD]');
  // @ts-ignore no @types/node in this project
  process.exit(1);
}
const events = parseEvents(readJson<{ events: unknown[] }>('data/events.json', { events: [] }).events);
const url = (env.VITE_SITE_URL ?? '').trim().replace(/\/+$/, '');
const msg = weekMessage(events, arg || todayInSA(), /^https:\/\/[^\s/]+/.test(url) ? url : '');
writeJsonAtomic('data/week.txt', msg + '\n');
console.log(msg);
