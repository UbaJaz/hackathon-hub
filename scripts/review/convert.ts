import { toMs, todayInSA } from '../../src/lib/dates';
import { validateEvent, type Event } from '../../src/lib/events';
import { sameEvent } from '../scrape/pipeline';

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
    for (const k of ['title', 'organiser', 'kind', 'mode', 'country', 'province', 'city', 'venue', 'start', 'end', 'registration_closes', 'url', 'price', 'prize', 'notes'])
      d[k] = str(q[k]);
    d.audience = Array.isArray(q.audience) ? q.audience.map(str).join(',') : str(q.audience);
    const r = (q.repeats ?? {}) as Record<string, unknown>;
    [d.repeat_day, d.repeat_time, d.repeat_until] = [str(r.day), str(r.time), str(r.until)];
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
    registration_closes: str(q.registration_closes),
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
    country: opt('country')?.toUpperCase() ?? null,
    province: opt('province') ?? null,
    city: opt('city') ?? null,
    venue: opt('venue'),
    start: d.start?.trim(),
    end: d.end?.trim(),
    registration_closes: opt('registration_closes') ?? null,
    url: d.url?.trim(),
    price: opt('price') ?? null,
    audience: opt('audience') ? d.audience.split(',').map((a) => a.trim()).filter(Boolean) : undefined,
    repeats: opt('repeat_day')
      ? { every: 'week', day: opt('repeat_day'), time: opt('repeat_time'), until: opt('repeat_until') }
      : undefined,
    tags: [],
    prize: opt('prize'),
    notes: opt('notes'),
    source: d.source || 'review',
    verified: true,
    dates_estimated: false,
  });
}

/** Applies a prompt answer to a prefilled value: blank keeps it, `-` clears it. */
export function answer(input: string, def = ''): string {
  const a = input.trim();
  return a === '-' ? '' : a || def;
}

export type Accepted = 'added' | 'replaced' | 'skipped';

/**
 * Builds the verified event from a draft and puts it in `events` (mutating). A matching event
 * (same id or `sameEvent`) that is unverified is replaced; a verified one is left alone ('skipped').
 * Throws the validateEvent message for a bad field, or if the event has already ended.
 */
export function acceptEvent(events: Event[], d: Draft, today = todayInSA()): { result: Accepted; event: Event } {
  const ev = buildEvent(d);
  // a repeating event has ended only after its `until` (same rule as `live` in parseEvents)
  if (ev.repeats ? (ev.repeats.until ?? '9999') < today : todayInSA(new Date(toMs(ev.end, ev.timezone, true))) < today) throw new Error(`event already ended on ${ev.end}`);
  const i = events.findIndex((e) => e.id === ev.id || sameEvent(e, ev));
  if (i < 0) {
    events.push(ev);
    return { result: 'added', event: ev };
  }
  if (events[i].verified) return { result: 'skipped', event: events[i] };
  events[i] = { ...ev, tags: ev.tags.length ? ev.tags : events[i].tags };
  return { result: 'replaced', event: events[i] };
}
