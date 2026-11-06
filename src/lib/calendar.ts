import { addDays, toMs } from './dates';
import type { Event } from './events';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const compact = (d: string) => d.replaceAll('-', '');
const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');

/** Google Calendar "add event" link: a reminder on the registration deadline if it is still ahead, else the event itself. */
export function googleCalendarUrl(e: Event, today: string): { label: string; href: string } {
  const remind = !!e.registration_closes && e.registration_closes >= today;
  let dates: string;
  if (remind) dates = `${compact(e.registration_closes!)}/${compact(addDays(e.registration_closes!, 1))}`;
  else {
    // a date-only end is exclusive for all-day entries; datetimes become UTC
    const ms = (v: string, isEnd = false) =>
      DATE_ONLY.test(v) ? compact(isEnd ? addDays(v, 1) : v) : utc(toMs(v, e.timezone, isEnd));
    dates = `${ms(e.start)}/${ms(e.end, true)}`;
  }
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: remind ? `Register: ${e.title}` : e.title,
    dates,
    details: e.url,
    location: e.mode === 'online' ? 'Online' : [e.venue, e.city, e.province, e.country].filter(Boolean).join(', '),
  });
  return {
    label: remind ? 'Remind me to register' : 'Add to calendar',
    href: `https://calendar.google.com/calendar/render?${params}`,
  };
}
