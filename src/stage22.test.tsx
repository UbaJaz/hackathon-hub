// @vitest-environment jsdom
// Stage 22: Cape Town first, a This week view, SITE_NAME.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import Root from './Root';
import type { Event } from './lib/events';
import { SITE_NAME, TAGLINE } from './lib/site';
import { weekEnd, weekView } from './lib/week';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const ev = (o: Partial<Event>): Event =>
  ({ id: 'x', title: 'X', organiser: 'O', kind: 'meetup', mode: 'in-person', country: 'ZA', city: 'Cape Town', province: 'Western Cape',
    start: '2026-12-02', end: '2026-12-02', timezone: 'Africa/Johannesburg', url: 'https://example.com/', tags: [], verified: true, source: 'seed', ...o }) as Event;

describe('This week range (SAST)', () => {
  it('ends on the coming Sunday', () => {
    expect(weekEnd('2026-11-30')).toBe('2026-12-06'); // Monday
    expect(weekEnd('2026-12-11')).toBe('2026-12-13'); // Friday
    expect(weekEnd('2026-12-05')).toBe('2026-12-13'); // Saturday: the following week
    expect(weekEnd('2026-12-06')).toBe('2026-12-13'); // Sunday: the following week
    expect(weekEnd('2026-12-07')).toBe('2026-12-13'); // Monday
  });
  it('uses the SAST day, not the machine clock', () => {
    // 2026-12-05 23:30 UTC is already Sunday 6 Dec 01:30 in SAST
    const sat = ev({ id: 'sat', start: '2026-12-05T23:30:00Z', end: '2026-12-05T23:59:00Z' });
    expect(weekView([sat], '2026-12-06').week.map((e) => e.id)).toEqual(['sat']);
  });
  it('puts events on the right side of Sunday', () => {
    const events = [ev({ id: 'in', start: '2026-12-06', end: '2026-12-06' }), ev({ id: 'out', start: '2026-12-07', end: '2026-12-07' }), ev({ id: 'past', start: '2026-12-01', end: '2026-12-02' })];
    const v = weekView(events, '2026-12-03');
    expect(v.week.map((e) => e.id)).toEqual(['in']);
    expect(v.later.map((e) => e.id)).toEqual(['out']);
  });
  it('on a Sunday, a Tuesday Cape Town event is This week, not Later', () => {
    const v = weekView([ev({ id: 'tue', start: '2026-12-08', end: '2026-12-08' })], '2026-12-06');
    expect(v.week.map((e) => e.id)).toEqual(['tue']);
    expect(v.later).toEqual([]);
  });
  it('includes online SA events, sorted by start', () => {
    const v = weekView([ev({ id: 'b', start: '2026-12-04', end: '2026-12-04' }), ev({ id: 'a', mode: 'online', city: null, province: null, start: '2026-12-03T18:00:00+02:00', end: '2026-12-03T19:00:00+02:00' })], '2026-12-03');
    expect(v.week.map((e) => e.id)).toEqual(['a', 'b']);
  });
  it('shows a weekly repeat by its next occurrence', () => {
    const rep = ev({ id: 'lean', mode: 'online', city: null, province: null, start: '2026-10-07', end: '2026-10-07', repeats: { every: 'week', day: 'wed', time: '18:00' } });
    const v = weekView([rep], '2026-12-03'); // Thursday: next Wednesday is after Sunday
    expect(v.week).toEqual([]);
    expect(weekView([rep], '2026-12-02').week.map((e) => e.start)).toEqual(['2026-12-02T18:00:00+02:00']);
    expect(weekView([rep], '2026-11-30').week).toHaveLength(1);
  });
});

describe('the page', () => {
  const events = [ev({ id: 'w', title: 'Week Meetup', start: '2026-12-04', end: '2026-12-04' }), ev({ id: 'l', title: 'Later Expo', start: '2026-12-20', end: '2026-12-20' })];
  it('first visit opens This week with its sections', () => {
    render(<App events={events} today="2026-12-03" />);
    expect(screen.getByRole('button', { name: /this week/i }).getAttribute('aria-pressed')).toBe('true');
    expect(within(screen.getByRole('heading', { name: /^This week/ }).closest('section')!).getByText('Week Meetup')).toBeTruthy();
    expect(within(screen.getByRole('heading', { name: /Later in Cape Town/ }).closest('section')!).getByText('Later Expo')).toBeTruthy();
  });
  it('a saved tab still wins', () => {
    localStorage.setItem('hackathon-hub:mode', JSON.stringify({ tab: 'near' }));
    render(<App events={events} today="2026-12-03" />);
    expect(screen.getByRole('button', { name: /near me/i }).getAttribute('aria-pressed')).toBe('true');
  });
  it('uses SITE_NAME in the header and the title, and says Cape Town', () => {
    render(<Root />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(SITE_NAME);
    expect(document.title).toBe(`${SITE_NAME}: ${TAGLINE}`);
    expect(screen.getByText(/Tech and science events in Cape Town for students/)).toBeTruthy();
    expect(screen.getByText(/Run a tech or science event in Cape Town/)).toBeTruthy();
  });
});
