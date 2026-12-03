// @vitest-environment jsdom
// Stage 21: broader events (kinds, audience, price, weekly repeats).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildEvent, draftFrom } from '../scripts/review/convert';
import App from './App';
import EventCard from './components/EventCard';
import { KINDS, parseEvents, validateEvent, type Event } from './lib/events';
import { occurrences } from './lib/repeats';
import { EMPTY_FORM, checkForm, submissionJson } from './lib/submit';
import { NO_FILTERS, filterEvents, windowEnd } from './lib/view';
import data from '../data/events.json';
import seed from '../data/seed/events.json';

afterEach(cleanup);
beforeEach(() => localStorage.clear());

const ev = (o: Partial<Event> = {}): Event => ({
  id: 'e1', title: 'Cape Hack', organiser: 'UCT', kind: 'hackathon', mode: 'online', country: 'ZA',
  start: '2026-11-14', end: '2026-11-15', url: 'https://uct.ac.za/hack', tags: [], source: 's', verified: true,
  dates_estimated: false, ...o,
});
const bad = (o: Record<string, unknown>, field: string) =>
  expect(() => validateEvent({ ...ev(), ...o })).toThrow(`invalid event e1: bad ${field}`);

describe('new fields validate', () => {
  it('accepts every new kind', () => {
    for (const kind of KINDS) expect(validateEvent(ev({ kind })).kind).toBe(kind);
    expect(KINDS).toHaveLength(9);
    bad({ kind: 'party' }, 'kind');
  });
  it('audience: non-empty array of known values, or absent', () => {
    expect(validateEvent(ev({ audience: ['high-school', 'professional'] })).audience).toEqual(['high-school', 'professional']);
    expect(validateEvent(ev()).audience).toBeUndefined();
    for (const a of [[], ['students'], 'university', [1]]) bad({ audience: a }, 'audience');
  });
  it('price: free, short text, null or absent', () => {
    for (const price of ['free', 'R50', 'R100-R250', null]) expect(() => validateEvent(ev({ price }))).not.toThrow();
    for (const price of ['', 42, 'x'.repeat(31)]) bad({ price }, 'price');
  });
  it('repeats: weekly with a weekday, optional time and until', () => {
    expect(() => validateEvent(ev({ repeats: { every: 'week', day: 'wed', time: '18:00', until: '2026-12-31' } }))).not.toThrow();
    expect(() => validateEvent(ev({ repeats: { every: 'week', day: 'sun' } }))).not.toThrow();
    for (const r of [
      { every: 'month', day: 'wed' }, { every: 'week', day: 'friday' }, { every: 'week', day: 'wed', time: '25:00' },
      { every: 'week', day: 'wed', time: '6pm' }, { every: 'week', day: 'wed', until: '2026-02-30' },
      { every: 'week', day: 'wed', until: 'soon' }, 'weekly', null,
    ]) bad({ repeats: r }, 'repeats');
  });
  it('a repeating event whose first dates are past is kept until `until` passes', () => {
    const r = ev({ start: '2026-01-07', end: '2026-01-07', repeats: { every: 'week', day: 'wed', until: '2026-12-31' } });
    expect(parseEvents([r], new Date('2026-12-01T10:00:00Z'))).toHaveLength(1);
    expect(parseEvents([r], new Date('2027-01-01T10:00:00Z'))).toHaveLength(0);
    expect(parseEvents([{ ...r, repeats: { every: 'week', day: 'wed' } }], new Date('2027-01-01T10:00:00Z'))).toHaveLength(1);
  });
});

describe('occurrences', () => {
  const weekly = ev({ start: '2026-11-25', end: '2026-11-25', repeats: { every: 'week', day: 'wed' } });
  const starts = (e: Event, today: string, end: string) => occurrences(e, today, end).map((o) => o.start);

  it('runs across a month boundary and stops at the window end (inclusive)', () => {
    expect(starts(weekly, '2026-11-25', '2026-12-09')).toEqual(['2026-11-25', '2026-12-02', '2026-12-09']);
    expect(starts(weekly, '2026-11-25', '2026-12-08')).toEqual(['2026-11-25', '2026-12-02']);
  });
  it('starts on the first matching weekday on or after today', () => {
    expect(starts(weekly, '2026-11-26', '2026-12-10')).toEqual(['2026-12-02', '2026-12-09']);
    expect(starts({ ...weekly, start: '2026-12-01', end: '2026-12-01' }, '2026-11-01', '2026-12-31')[0]).toBe('2026-12-02');
  });
  it('stops at until', () => {
    const e = { ...weekly, repeats: { every: 'week' as const, day: 'wed' as const, until: '2026-12-02' } };
    expect(starts(e, '2026-11-25', '2027-11-25')).toEqual(['2026-11-25', '2026-12-02']);
  });
  it('covers the rolling window and each occurrence keeps the duration', () => {
    const all = occurrences({ ...weekly, end: '2026-11-26' }, '2026-11-25', windowEnd('2026-11-25'));
    expect(all).toHaveLength(53);
    expect(all.at(-1)!.start).toBe('2027-11-24');
    expect(all[1]).toMatchObject({ start: '2026-12-02', end: '2026-12-03' });
  });
  it('timed events use the SAST time and keep their length', () => {
    const e = ev({ start: '2026-11-25T18:00:00+02:00', end: '2026-11-25T19:30:00+02:00', repeats: { every: 'week', day: 'wed' } });
    expect(occurrences(e, '2026-11-26', '2026-12-31')[0]).toMatchObject({ start: '2026-12-02T18:00:00+02:00', end: '2026-12-02T19:30:00+02:00' });
    const t = { ...e, repeats: { every: 'week' as const, day: 'wed' as const, time: '17:00' } };
    expect(occurrences(t, '2026-11-26', '2026-12-31')[0]).toMatchObject({ start: '2026-12-02T17:00:00+02:00', end: '2026-12-02T18:30:00+02:00' });
  });
  it('a non-repeating event comes back unchanged', () => {
    const e = ev();
    expect(occurrences(e, '2026-11-01', '2027-11-01')).toEqual([e]);
  });
});

describe('filters and search', () => {
  const events = [
    ev({ id: 'u', title: 'Uni Day', audience: ['university'], price: 'free' }),
    ev({ id: 'd', title: 'Default Day', price: 'R50' }),
    ev({ id: 'h', title: 'School Expo', kind: 'expo', audience: ['high-school'] }),
    ev({ id: 'p', title: 'Pro Talk', kind: 'talk', audience: ['professional', 'university'], price: 'R100-R250' }),
  ];
  const ids = (f: object) => filterEvents(events, { ...NO_FILTERS, ...f }).map((e) => e.id);
  it('defaults to university (absent audience counts as university)', () => {
    expect(ids({})).toEqual(['u', 'd', 'p']);
    expect(ids({ audience: 'high-school' })).toEqual(['h']);
    expect(ids({ audience: 'professional' })).toEqual(['p']);
    expect(ids({ audience: '' })).toEqual(['u', 'd', 'h', 'p']);
  });
  it('free only keeps only free events', () => {
    expect(ids({ freeOnly: true })).toEqual(['u']);
    expect(ids({ freeOnly: true, audience: '' })).toEqual(['u']);
  });
  it('filters by the new kinds', () => {
    expect(ids({ kind: 'talk' })).toEqual(['p']);
    expect(ids({ kind: 'expo', audience: '' })).toEqual(['h']);
  });
  it('search covers kind, audience and price', () => {
    expect(ids({ query: 'talk', audience: '' })).toEqual(['p']);
    expect(ids({ query: 'high school', audience: '' })).toEqual(['h']);
    expect(ids({ query: 'professional', audience: '' })).toEqual(['p']);
    expect(ids({ query: 'R100', audience: '' })).toEqual(['p']);
    expect(ids({ query: 'free', audience: '' })).toEqual(['u']);
  });
});

describe('cards and the page', () => {
  const card = (e: Event) => render(<ul><EventCard event={e} today="2026-11-04" /></ul>);
  it('shows Free or the price, audience tags and the repeat line', () => {
    card(ev({ price: 'free', audience: ['high-school', 'university'], start: '2026-11-04T18:00:00+02:00', end: '2026-11-04T19:00:00+02:00', repeats: { every: 'week', day: 'wed', time: '18:00' } }));
    expect(screen.getByText('Free')).toBeTruthy();
    expect(screen.getByText('Every Wednesday 18:00')).toBeTruthy();
    const aud = within(screen.getByLabelText('Audience tags'));
    expect(aud.getByText('high school')).toBeTruthy();
    expect(aud.getByText('university')).toBeTruthy();
  });
  it('shows a price text, and no price badge when unknown', () => {
    card(ev({ price: 'R50' }));
    expect(screen.getByText('R50')).toBeTruthy();
    cleanup();
    card(ev({ price: null }));
    expect(document.querySelector('.badge.price')).toBeNull();
  });

  const events = [
    ev({ id: 'once', title: 'One Off', start: '2026-11-10', end: '2026-11-10' }),
    ev({ id: 'school', title: 'School Expo', audience: ['high-school'], start: '2026-11-11', end: '2026-11-11' }),
    ev({ id: 'rep', title: 'Lean Startup', kind: 'meetup', price: 'free', start: '2026-10-07', end: '2026-10-07', repeats: { every: 'week', day: 'wed', time: '18:00' } }),
    ev({ id: 'ended', title: 'Ended Series', start: '2026-10-07', end: '2026-10-07', repeats: { every: 'week', day: 'wed', until: '2026-10-28' } }),
  ];
  it('lists a repeating event once in "Repeating events", at its next date, not in Upcoming', () => {
    localStorage.setItem('hackathon-hub:mode', JSON.stringify({ tab: 'sa' })); // stage 22: first visit opens This week, so pin the old tab
    render(<App events={events} today="2026-11-04" />);
    const sec = screen.getByRole('heading', { name: /Repeating events/ }).closest('section')!;
    expect(within(sec).getAllByText('Lean Startup')).toHaveLength(1);
    expect(within(sec).getByText('Every Wednesday 18:00')).toBeTruthy();
    expect(within(sec).getByText(/4 Nov 2026, 18:00 SAST/)).toBeTruthy();
    const up = screen.getByRole('heading', { name: /^Upcoming/ }).closest('section')!;
    expect(within(up).queryByText('Lean Startup')).toBeNull();
    expect(screen.queryByText('Ended Series')).toBeNull();
  });
  it('hides high-school events until the audience filter changes, and Free only filters', () => {
    localStorage.setItem('hackathon-hub:mode', JSON.stringify({ tab: 'sa' })); // stage 22: first visit opens This week, so pin the old tab
    render(<App events={events} today="2026-11-04" />);
    expect(screen.queryByText('School Expo')).toBeNull();
    fireEvent.change(screen.getByLabelText('Audience'), { target: { value: 'high-school' } });
    expect(screen.getByText('School Expo')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Audience'), { target: { value: '' } });
    fireEvent.click(screen.getByLabelText('Free only'));
    expect(screen.getByText('Lean Startup')).toBeTruthy();
    expect(screen.queryByText('One Off')).toBeNull();
  });
  it('the Kind filter lists the new kinds', () => {
    render(<App events={events} today="2026-11-04" />);
    const options = within(screen.getByLabelText('Kind')).getAllByRole('option').map((o) => o.getAttribute('value'));
    expect(options).toEqual(['', ...KINDS]);
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'meetup' } });
    expect(screen.getByText('Lean Startup')).toBeTruthy();
    expect(screen.queryByText('One Off')).toBeNull();
  });
});

describe('submit form and review CLI carry the new fields', () => {
  it('submissionJson has audience, price and repeats (null when blank)', () => {
    const j = JSON.parse(submissionJson({ ...EMPTY_FORM, kind: 'meetup', audience: 'professional', price: ' R50 ', repeat_day: 'wed', repeat_time: '18:00' }));
    expect(j).toMatchObject({ kind: 'meetup', audience: ['professional'], price: 'R50', repeats: { every: 'week', day: 'wed', time: '18:00' } });
    const blank = JSON.parse(submissionJson(EMPTY_FORM));
    expect(blank).toMatchObject({ audience: ['university'], price: null, repeats: null });
  });
  it('checkForm rejects a bad price, weekday, time and audience', () => {
    expect(Object.keys(checkForm({ ...EMPTY_FORM, price: 'x'.repeat(31), repeat_day: 'xyz', repeat_time: '9am', audience: 'kids' }))).toEqual(
      expect.arrayContaining(['price', 'repeat_day', 'repeat_time', 'audience']),
    );
  });
  it('the submit page has the new fields', async () => {
    const { Submit } = await import('./pages');
    render(<Submit email="a@b.co" />);
    for (const l of [/^Audience/, /^Price/, /^Repeats every week/, /^Repeat time/]) expect(screen.getByLabelText(l)).toBeTruthy();
    expect(within(screen.getByLabelText('Kind')).getAllByRole('option')).toHaveLength(KINDS.length);
  });
  it('review: a submission prefills the fields and buildEvent makes a valid event', () => {
    const d = draftFrom({ title: 'Lean Startup', organiser: 'LS', kind: 'meetup', mode: 'online', country: 'ZA', start: '2036-12-02', end: '2036-12-02', url: 'https://x.co/e', audience: ['university', 'professional'], price: 'free', repeats: { every: 'week', day: 'wed', time: '18:00', until: '2037-06-30' } }, 'submission');
    expect(d).toMatchObject({ audience: 'university,professional', price: 'free', repeat_day: 'wed', repeat_time: '18:00', repeat_until: '2037-06-30' });
    expect(buildEvent(d)).toMatchObject({ kind: 'meetup', audience: ['university', 'professional'], price: 'free', repeats: { every: 'week', day: 'wed', time: '18:00', until: '2037-06-30' } });
    expect(buildEvent({ ...d, price: '', audience: '', repeat_day: '' })).toMatchObject({ price: null, audience: undefined, repeats: undefined });
    expect(() => buildEvent({ ...d, audience: 'kids' })).toThrow('bad audience');
  });
});

describe('data migration', () => {
  const all = [...data.events, ...seed.events] as unknown as Event[];
  it('every event in both files has a valid audience and still validates', () => {
    for (const e of all) {
      expect(Array.isArray(e.audience) && e.audience.length > 0, e.id).toBe(true);
      expect(() => validateEvent(e), e.id).not.toThrow();
    }
  });
  it('school events are high-school, the rest university', () => {
    const aud = (id: string) => all.find((e) => e.id === id)?.audience;
    expect(aud('waicy-2026')).toEqual(['high-school']);
    expect(aud('devpost-mca-2026-projects')).toEqual(['university']);
  });
});
