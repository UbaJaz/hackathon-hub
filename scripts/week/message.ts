import { SA_TZ, addDays, todayInSA, toMs } from '../../src/lib/dates';
import type { Event } from '../../src/lib/events';
import { NO_FILTERS, filterEvents, priceLabel } from '../../src/lib/view';
import { weekEnd, weekView } from '../../src/lib/week';

export const MAX_CHARS = 4000;

const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: SA_TZ, ...o }).format(new Date(ms));
const utc = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(`${d}T00:00:00Z`));
const dayLabel = (d: string) => utc(d, { weekday: 'short', day: 'numeric' });

/** WhatsApp text for the week from `today` to Sunday. `siteUrl` ('' = none) is the last line. */
export function weekMessage(events: Event[], today: string, siteUrl = ''): string {
  const sun = weekEnd(today);
  const sameMonth = today.slice(0, 7) === sun.slice(0, 7);
  const range = today === sun ? '' : `${dayLabel(today)}${sameMonth ? '' : ` ${utc(today, { month: 'short' })}`} - `;
  const head = `This week in Cape Town tech & science (${range}${dayLabel(sun)} ${utc(sun, { month: 'short' })})`;
  // Same audience as the site's default view (university).
  const all = weekView(filterEvents(events, NO_FILTERS), today).week.map((e) => {
    const timed = e.start.includes('T');
    const ms = toMs(e.start, e.timezone);
    const start = timed ? todayInSA(new Date(ms)) : e.start;
    const where = e.mode === 'online' ? 'Online' : [e.venue, e.city].filter(Boolean).join(', ') || 'Cape Town';
    const price = priceLabel(e);
    const text = [`*${e.title}*`, [timed ? `${fmt(ms, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} SAST` : 'All day', where, price].filter(Boolean).join(' | '), e.url].join('\n');
    const ends = e.end.includes('T') ? todayInSA(new Date(toMs(e.end, e.timezone, true))) : e.end;
    // An event already under way (e.g. a months-long online challenge) goes in one "Still open" list, not under a day every week.
    return start < today
      ? { day: '', text: `*${e.title}* (until ${utc(ends, { day: 'numeric', month: 'short' })})
${e.url}` }
      : { day: start, text };
  });
  const list = [...all.filter((x) => x.day), ...all.filter((x) => !x.day)];
  const render = (n: number) => {
    const parts = [head];
    let last: string | null = null;
    for (const { day, text } of list.slice(0, n)) {
      if (day !== last) parts.push(day ? `*${utc(day, { weekday: 'long', day: 'numeric', month: 'short' })}*` : '*Still open*');
      last = day;
      parts.push(text);
    }
    if (!list.length) parts.push('No events listed yet.');
    if (n < list.length) parts.push(`+ ${list.length - n} more not shown`);
    if (siteUrl) parts.push(`More events: ${siteUrl}`);
    return parts.join('\n\n');
  };
  let n = list.length;
  while (n > 0 && render(n).length > MAX_CHARS) n--;
  return render(n);
}
