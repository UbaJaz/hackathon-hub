// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import type { Event } from './lib/events';
import { filterEvents, formatDate, formatRange, NO_FILTERS, splitSections } from './lib/view';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const tabs = () => within(screen.getByRole('group', { name: 'Mode' }));
const openTab = (name: RegExp) => fireEvent.click(tabs().getByRole('button', { name }));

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
  ev({ id: 'd', title: 'Too Far', start: '2027-11-15', end: '2027-11-16' }),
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
  it('splits sections and drops events after the rolling window end', () => {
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
  it('drops events that ended before today in SAST', () => {
    const list = [
      ev({ id: 'ended', start: '2026-10-20', end: '2026-10-25' }),
      ev({ id: 'ended-dt', start: '2026-10-20T09:00:00+02:00', end: '2026-10-25T23:00:00+02:00' }),
      ev({ id: 'ends-today', start: '2026-10-20', end: '2026-10-26' }),
    ];
    expect(splitSections(list, '2026-10-26').now.map((e) => e.id)).toEqual(['ends-today']);
  });
  it('places a date-only event in a zone ahead of SAST by the dates its card shows', () => {
    const tokyo = ev({ id: 'tk', timezone: 'Asia/Tokyo', start: '2026-10-28', end: '2026-10-29' });
    const r = splitSections([tokyo], '2026-10-27');
    expect(r.now).toEqual([]);
    expect(r.upcoming.map((e) => e.id)).toEqual(['tk']);
    expect(splitSections([tokyo], '2026-10-29').now.map((e) => e.id)).toEqual(['tk']);
  });
  it('filters by query, kind and tag', () => {
    expect(filterEvents(events, { ...NO_FILTERS, query: 'cape' }).map((e) => e.id)).toEqual(['b']);
    expect(filterEvents(events, { ...NO_FILTERS, kind: 'competition' }).map((e) => e.id)).toEqual(['b']);
    expect(filterEvents(events, { ...NO_FILTERS, tag: 'web' }).map((e) => e.id)).toEqual(['a']);
  });
});

describe('App', () => {
  const renderApp = () => {
    const r = render(<App events={events} today={today} />);
    openTab(/online in sa/i);
    return r;
  };

  it('shows sections and hides events beyond the window', () => {
    renderApp();
    const now = screen.getByRole('heading', { name: /happening now/i }).closest('section')!;
    const up = screen.getByRole('heading', { name: /upcoming/i }).closest('section')!;
    expect(within(now).getByText('Running Hack')).toBeTruthy();
    expect(within(up).getByText('Later Cup')).toBeTruthy();
    expect(screen.queryByText('Too Far')).toBeNull();
    expect(screen.getByText(/for the next 12 months/)).toBeTruthy();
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
    openTab(/online in sa/i);
    expect(screen.getByText('South Africa')).toBeTruthy();
    openTab(/online worldwide/i);
    expect(screen.getByText('Worldwide')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'worldwide' } });
    expect(screen.getByText('Global Jam')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'south africa' } });
    expect(screen.queryByText('Global Jam')).toBeNull();
  });

  describe('modes', () => {
    const modeEvents = [
      ev({ id: 'ct', title: 'Cape Hack', mode: 'in-person', city: 'Cape Town', province: 'Western Cape' }),
      ev({ id: 'st', title: 'Stellies Hack', mode: 'in-person', city: 'Stellenbosch', province: 'Western Cape' }),
      ev({ id: 'jb', title: 'Joburg Hack', mode: 'in-person', city: 'Johannesburg', province: 'Gauteng' }),
      ev({ id: 'sa', title: 'SA Online' }),
      ev({ id: 'w', title: 'World Online', country: 'US', start: '2026-11-01T14:00:00+02:00', end: '2026-11-01T18:00:00+02:00' }),
      ev({ id: 'night', title: 'Night Online', country: 'US', start: '2026-11-01T23:00:00+02:00', end: '2026-11-02T03:00:00+02:00' }),
    ];
    const renderModes = (list = modeEvents) => render(<App events={list} today={today} />);
    const saveTab = (tab: string, more: object = {}) =>
      localStorage.setItem('hackathon-hub:mode', JSON.stringify({ tab, ...more }));

    it('shows counts per tab and filters by tab', () => {
      renderModes();
      expect(screen.getByRole('button', { name: 'Near me (3)' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Online in SA (1)' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Online worldwide (1)' })).toBeTruthy();
      openTab(/near me/i);
      expect(screen.getByText('Cape Hack')).toBeTruthy();
      expect(screen.queryByText('SA Online')).toBeNull();
      openTab(/online worldwide/i);
      expect(screen.getByText('World Online')).toBeTruthy();
      expect(screen.queryByText('Night Online')).toBeNull();
    });

    it('narrows Near me by province, city and radius, and remembers the choice', () => {
      saveTab('near');
      const { unmount } = renderModes();
      fireEvent.change(screen.getByLabelText('Province'), { target: { value: 'Western Cape' } });
      expect(screen.queryByText('Joburg Hack')).toBeNull();
      fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Cape Town' } });
      fireEvent.change(screen.getByLabelText(/radius/i), { target: { value: '20' } });
      expect(screen.queryByText('Stellies Hack')).toBeNull();
      fireEvent.change(screen.getByLabelText(/radius/i), { target: { value: '100' } });
      expect(screen.getByText('Stellies Hack')).toBeTruthy();
      unmount();
      renderModes();
      expect((screen.getByLabelText('Province') as HTMLSelectElement).value).toBe('Western Cape');
      expect((screen.getByLabelText('City') as HTMLSelectElement).value).toBe('Cape Town');
      expect((screen.getByLabelText(/radius/i) as HTMLInputElement).value).toBe('100');
      openTab(/online in sa/i);
      cleanup();
      renderModes();
      expect(tabs().getByRole('button', { name: /online in sa/i }).getAttribute('aria-pressed')).toBe('true');
    });

    it('ignores corrupt stored preferences', () => {
      localStorage.setItem('hackathon-hub:mode', '{"tab":"x","province":"Narnia","radiusKm":-5}');
      renderModes();
      // an unknown saved tab counts as a first visit, which opens Online in SA
      expect(tabs().getByRole('button', { name: /online in sa/i }).getAttribute('aria-pressed')).toBe('true');
      openTab(/near me/i);
      expect((screen.getByLabelText('Province') as HTMLSelectElement).value).toBe('');
    });

    it('first visit opens Online in SA, then falls back to Near me, then Online worldwide', () => {
      renderModes();
      expect(tabs().getByRole('button', { name: /online in sa/i }).getAttribute('aria-pressed')).toBe('true');
      cleanup();
      renderModes(modeEvents.filter((e) => e.id !== 'sa'));
      expect(tabs().getByRole('button', { name: /near me/i }).getAttribute('aria-pressed')).toBe('true');
      cleanup();
      renderModes(modeEvents.filter((e) => e.id === 'w'));
      expect(tabs().getByRole('button', { name: /online worldwide/i }).getAttribute('aria-pressed')).toBe('true');
    });

    it('a saved tab wins over the first-visit default', () => {
      saveTab('world');
      renderModes();
      expect(tabs().getByRole('button', { name: /online worldwide/i }).getAttribute('aria-pressed')).toBe('true');
    });

    it('drops a saved city outside a non-empty saved province, keeps it when the province is empty', () => {
      saveTab('near', { province: 'Gauteng', city: 'Cape Town' });
      renderModes();
      expect((screen.getByLabelText('City') as HTMLSelectElement).value).toBe('');
      cleanup();
      saveTab('near', { province: '', city: 'Cape Town' });
      renderModes();
      expect((screen.getByLabelText('City') as HTMLSelectElement).value).toBe('Cape Town');
    });

    it('notes under Online worldwide that events without times are included', () => {
      renderModes();
      expect(screen.queryByText(/without listed times/i)).toBeNull();
      openTab(/online worldwide/i);
      expect(screen.getByText(/events without listed times are included because their hours are unknown/i)).toBeTruthy();
    });

    it('suggests other modes when a tab is empty', () => {
      saveTab('near');
      renderModes();
      fireEvent.change(screen.getByLabelText('Province'), { target: { value: 'Limpopo' } });
      expect(screen.getByRole('status').textContent).toContain('Nothing in this mode');
      fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: /online in sa/i }));
      expect(screen.getByText('SA Online')).toBeTruthy();
    });
  });

  it('shows one "no events match" message with a Clear filters button when filters leave nothing', () => {
    renderApp();
    const status = screen.getByRole('status'); // always mounted, so changes are announced
    expect(status.textContent).toBe('');
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'zzzz' } });
    expect(screen.getByRole('status')).toBe(status);
    expect(status.textContent).toContain('No events match your search');
    expect(screen.queryByText('Nothing here.')).toBeNull();
    expect(screen.queryByRole('heading', { name: /happening now/i })).toBeNull();
    fireEvent.click(within(status).getByRole('button', { name: 'Clear filters' }));
    expect((screen.getByLabelText('Search') as HTMLInputElement).value).toBe('');
    expect(screen.getByText('Running Hack')).toBeTruthy();
    expect(status.textContent).toBe('');
  });

  it('shows a message instead of a blank page when rendering events throws', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = { ...ev({ id: 'bad' }), tags: null } as unknown as Event;
    render(<App events={[bad]} today={today} />);
    expect(screen.getByText(/something went wrong loading events/i)).toBeTruthy();
    spy.mockRestore();
  });
});
