import { validateEvent, type Event } from '../../src/lib/events';

/** One queued record from data/review/linkedin.json or submissions.json; `status` is set once reviewed. */
export interface Queued {
  status?: 'accepted' | 'rejected';
  [key: string]: unknown;
}

export type Draft = Record<string, string>;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export const isPending = (q: Queued) => !q.status;

const COMPETITION = /\b(competition|challenge|olympiad)\b/i;

/** Best-guess event fields for a queued record (LinkedIn candidate or website submission). The owner confirms them. */
export function draftFrom(q: Queued, from: 'linkedin' | 'submission'): Draft {
  if (from === 'submission') {
    const d: Draft = {};
    for (const k of ['title', 'organiser', 'kind', 'mode', 'country', 'province', 'city', 'venue', 'start', 'end', 'url', 'prize', 'notes'])
      d[k] = str(q[k]);
    d.country ||= 'ZA';
    d.source = 'submission';
    return d;
  }
  const dates = Array.isArray(q.dates) ? (q.dates as string[]) : [];
  const name = str(q.name);
  const place = str(q.city) || str(q.province);
  return {
    title: name,
    organiser: str(q.author) || 'LinkedIn',
    kind: COMPETITION.test(name) && !/hackathon/i.test(name) ? 'competition' : 'hackathon',
    mode: place ? 'in-person' : 'online',
    country: q.southAfrica ? 'ZA' : '',
    province: str(q.province),
    city: str(q.city),
    start: dates[0] ?? '',
    end: dates[dates.length - 1] ?? '',
    url: str(q.link),
    source: 'linkedin',
  };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

/** Turns a confirmed draft into a verified Event; throws the validateEvent message if a field is bad. */
export function buildEvent(d: Draft): Event {
  const opt = (k: string) => (d[k]?.trim() ? d[k].trim() : undefined);
  return validateEvent({
    id: `review-${slug(d.title ?? '')}-${(d.start ?? '').slice(0, 10)}`,
    title: d.title?.trim(),
    organiser: d.organiser?.trim(),
    kind: d.kind,
    mode: d.mode,
    country: opt('country') ?? null,
    province: opt('province') ?? null,
    city: opt('city') ?? null,
    venue: opt('venue'),
    start: d.start?.trim(),
    end: d.end?.trim(),
    url: d.url?.trim(),
    tags: [],
    prize: opt('prize'),
    notes: opt('notes'),
    source: d.source || 'review',
    verified: true,
    dates_estimated: false,
  });
}

/** Adds the event to the events list unless the id or URL is already there. Returns true when added. */
export function addEvent(events: Event[], ev: Event): boolean {
  if (events.some((e) => e.id === ev.id || e.url === ev.url)) return false;
  events.push(ev);
  return true;
}
