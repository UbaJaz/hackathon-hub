// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import type { Event } from './lib/events';
import { filterEvents, formatDate, formatRange, NO_FILTERS, splitSections } from './lib/view';

afterEach(cleanup);

const ev = (o: Partial<Event>): Event => ({
  id: 'x',
  title: 'X',
  organiser: 'Org',
  kind: 'hackathon',
  mode: 'online',
  country: 'ZA',
  start: '2026-11-01',
  end: '2026-11-02',
  url: 'https://example.com/',
  tags: ['ai'],
  source: 's',
  verified: true,
  dates_estimated: false,
  ...o,
});

const events = [
  ev({ id: 'a', title: 'Running Hack', start: '2026-10-20', end: '2026-11-30', prize: 'R10 000', tags: ['ai', 'web'] }),
  ev({ id: 'b', title: 'Later Cup', kind: 'competition', start: '2026-12-01', end: '2026-12-02', verified: false, city: 'Cape Town', tags: ['robotics'] }),
  ev({ id: 'c', title: 'Estimated Jam', start: '2026-11-10', end: '2026-11-11', dates_estimated: true }),
  ev({ id: 'd', title: 'Too Far', start: '2027-01-15', end: '2027-01-16' }),
];
const today = '2026-10-26';

describe('view helpers', () => {
  it('formats date-only values without shifting the day', () => {
    expect(formatDate('2026-11-05')).toBe('5 Nov 2026');
  });
  it('formats datetimes in SAST', () => {
    expect(formatDate('2026-11-05T07:00:00Z')).toContain('09:00 SAST');
  });
  it('collapses a single-day range', () => {
    expect(formatRange({ start: '2026-11-05', end: '2026-11-05' })).toBe('5 Nov 2026');
  });
  it('splits sections and drops events after 31 Dec 2026', () => {
    const { now, upcoming } = splitSections(events, today);
    expect(now.map((e) => e.id)).toEqual(['a']);
    expect(upcoming.map((e) => e.id)).toEqual(['b', 'c']);
  });
  it('formats offset-less datetimes as wall time in the event timezone, shown in SAST', () => {
    expect(formatDate('2026-11-05T09:00:00', 'America/New_York')).toBe('5 Nov 2026, 16:00 SAST');
    expect(formatDate('2026-11-05T09:00:00')).toBe('5 Nov 2026, 09:00 SAST');
    expect(formatRange({ start: '2026-11-05T09:00:00', end: '2026-11-05T17:00:00', timezone: 'America/New_York' })).toBe(
      '5 Nov 2026, 16:00 SAST – 6 Nov 2026, 00:00 SAST',
    );
  });
  it('compares SAST dates: a late-evening New York end still shows at 03:00 SAST on 6 Nov', () => {
    const e = ev({ id: 'ny', start: '2026-11-01', end: '2026-11-05T22:00:00-05:00' });
    expect(splitSections([e], '2026-11-06').now.map((x) => x.id)).toEqual(['ny']);
    const late = ev({ id: 'late', start: '2026-11-05T22:00:00-05:00', end: '2026-11-06' }); // starts 6 Nov SAST
    expect(splitSections([late], '2026-11-05').upcoming.map((x) => x.id)).toEqual(['late']);
    expect(splitSections([late], '2026-11-06').now.map((x) => x.id)).toEqual(['late']);
  });
  it('shows South African events first and sorts "now" by closing soonest', () => {
    const list = [
      ev({ id: 'w1', country: null, start: '2026-11-01', end: '2026-11-03' }),
      ev({ id: 'za-late', start: '2026-10-01', end: '2026-12-01' }),
      ev({ id: 'za-soon', start: '2026-10-01', end: '2026-11-02' }),
      ev({ id: 'u-w', country: 'US', start: '2026-11-10', end: '2026-11-11' }),
      ev({ id: 'u-za', start: '2026-11-12', end: '2026-11-13' }),
    ];
    const { now, upcoming } = splitSections(list, '2026-10-26');
    expect(now.map((e) => e.id)).toEqual(['za-soon', 'za-late']);
    expect(upcoming.map((e) => e.id)).toEqual(['u-za', 'w1', 'u-w']);
    expect(splitSections(list, '2026-11-01').now.map((e) => e.id)).toEqual(['za-soon', 'za-late', 'w1']);
  });
  it('filters by query, kind and tag', () => {
    expect(filterEvents(events, { ...NO_FILTERS, query: 'cape' }).map((e) => e.id)).toEqual(['b']);
    expect(filterEvents(events, { ...NO_FILTERS, kind: 'competition' }).map((e) => e.id)).toEqual(['b']);
    expect(filterEvents(events, { ...NO_FILTERS, tag: 'web' }).map((e) => e.id)).toEqual(['a']);
  });
});

describe('App', () => {
  const renderApp = () => render(<App events={events} today={today} />);

  it('shows sections and hides events beyond the window', () => {
    renderApp();
    const now = screen.getByRole('heading', { name: /happening now/i }).closest('section')!;
    const up = screen.getByRole('heading', { name: /upcoming/i }).closest('section')!;
    expect(within(now).getByText('Running Hack')).toBeTruthy();
    expect(within(up).getByText('Later Cup')).toBeTruthy();
    expect(screen.queryByText('Too Far')).toBeNull();
    expect(screen.getByText(/until 31 Dec 2026/)).toBeTruthy();
  });

  it('renders card details, badges and an external link', () => {
    renderApp();
    expect(screen.getByText('Prize: R10 000')).toBeTruthy();
    expect(screen.getAllByText('unverified')).toHaveLength(1);
    expect(screen.getAllByText('dates estimated')).toHaveLength(1);
    const link = screen.getByRole('link', { name: /view event running hack/i });
    expect(link.getAttribute('href')).toBe('https://example.com/');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('filters with the search box and selects', () => {
    renderApp();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'estimated' } });
    expect(screen.queryByText('Running Hack')).toBeNull();
    expect(screen.getByText('Estimated Jam')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'competition' } });
    expect(screen.queryByText('Estimated Jam')).toBeNull();
    expect(screen.getByText('Later Cup')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'robotics' } });
    expect(screen.queryByText('Running Hack')).toBeNull();
    expect(screen.getByText('Later Cup')).toBeTruthy();
  });

  it('shows South Africa or Worldwide when there is no venue, city or province, and searches it', () => {
    render(
      <App
        events={[ev({ id: 'z', title: 'ZA Online' }), ev({ id: 'g', title: 'Global Jam', country: null })]}
        today={today}
      />,
    );
    expect(screen.getByText('South Africa')).toBeTruthy();
    expect(screen.getByText('Worldwide')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'worldwide' } });
    expect(screen.queryByText('ZA Online')).toBeNull();
    expect(screen.getByText('Global Jam')).toBeTruthy();
  });

  it('shows an empty message when nothing matches', () => {
    renderApp();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'zzzz' } });
    expect(screen.getAllByText('Nothing here.')).toHaveLength(2);
  });
});
