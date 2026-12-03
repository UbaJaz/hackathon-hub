// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import type { Event } from './lib/events';
import { nearMe, saFriendly } from './lib/modes';
import { splitSections } from './lib/view';
import { dedupe, merge, normalise } from '../scripts/scrape/pipeline';

afterEach(() => { cleanup(); localStorage.clear(); });
const ev = (o: Partial<Event>): Event => ({
  id: 'x', title: 'X', organiser: 'O', kind: 'hackathon', mode: 'online', country: 'ZA',
  start: '2026-11-01', end: '2026-11-02', url: 'https://example.com/', tags: [], source: 's',
  verified: true, dates_estimated: false, ...o,
});

describe('review regressions (stage 1-7)', () => {
  it('K6b restores a non-default saved radius', () => {
    localStorage.setItem('hackathon-hub:mode', JSON.stringify({ tab: 'near', province: '', city: 'Cape Town', radiusKm: 250 }));
    render(<App events={[]} today="2026-10-26" />);
    expect((screen.getByLabelText(/radius/i) as HTMLInputElement).value).toBe('250');
  });
  it('K3a a scraped event with the same id never replaces a verified entry', () => {
    const v = ev({ id: 'v', prize: 'R1' });
    const r = merge([v], [ev({ id: 'v', prize: 'R999', verified: false })]);
    expect(r.events).toEqual([v]);
    expect(r).toMatchObject({ updated: 0, skipped: 1 });
  });
  it('K3b an unverified entry matched only by URL is not replaced by a different id', () => {
    const old = ev({ id: 'u', url: 'https://u.example/', title: 'Uni Hack', verified: false, prize: 'R1' });
    const r = merge([old], [ev({ id: 'other', url: 'https://u.example/?ref=x', title: 'Uni Hack', verified: false, prize: 'R9' })]);
    expect(r.events).toEqual([old]);
    expect(r.skipped).toBe(1);
  });
  it('K3c a verified entry matched only by title+date is kept and the copy skipped', () => {
    const v = ev({ id: 'v', url: 'https://organiser.example/hack', title: 'Wits Hackathon 2026', start: '2026-11-14', end: '2026-11-15' });
    const r = merge([v], [ev({ id: 'devpost-wits', url: 'https://wits.devpost.com/', title: 'Wits Hackathon 2026', start: '2026-11-14', end: '2026-11-16', verified: false })]);
    expect(r.events).toEqual([v]);
  });
  it('K8 tab counts follow the search box and the rolling window', () => {
    render(<App today="2026-10-26" events={[
      ev({ id: 'a', title: 'Alpha Online' }), ev({ id: 'b', title: 'Beta Online' }),
      ev({ id: 'late', title: 'Next Year', start: '2027-10-27', end: '2027-10-28' }),
    ]} />);
    expect(within(screen.getByRole('group', { name: 'Mode' })).getByRole('button', { name: 'Online in SA (2)' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'alpha' } });
    expect(within(screen.getByRole('group', { name: 'Mode' })).getByRole('button', { name: 'Online in SA (1)' })).toBeTruthy();
  });
  it('K2c a zero-length online event at 10:00 SAST is friendly', () => {
    expect(saFriendly(ev({ country: null, start: '2026-11-10T08:00:00Z', end: '2026-11-10T08:00:00Z' }))).toBe(true);
  });
  it('K2d date-only Dhaka event: 09:00-17:00 there is 05:00-13:00 SAST', () => {
    expect(saFriendly(ev({ country: null, start: '2026-11-10', end: '2026-11-10', timezone: 'Asia/Dhaka' }))).toBe(true);
  });
  it('K9 an event starting on 31 Dec 2026 is inside the window', () => {
    expect(splitSections([ev({ id: 'nye', start: '2026-12-31', end: '2026-12-31' })], '2026-10-26').upcoming).toHaveLength(1);
  });
  it('K11 changing province drops a city from another province (filter, not just the select)', () => {
    localStorage.setItem('hackathon-hub:mode', JSON.stringify({ tab: 'near' })); // stage 22: first visit opens This week, so pin the old tab
    render(<App events={[ev({ id: 'j', title: 'Joburg Hack', mode: 'in-person', city: 'Johannesburg', province: 'Gauteng' })]} today="2026-10-26" />);
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Cape Town' } });
    fireEvent.change(screen.getByLabelText('Province'), { target: { value: 'Gauteng' } });
    expect(screen.getByText('Joburg Hack')).toBeTruthy();
  });
  it('K6c an out-of-range stored radius falls back to the default', () => {
    localStorage.setItem('hackathon-hub:mode', JSON.stringify({ tab: 'near', city: 'Cape Town', radiusKm: 99999 }));
    render(<App events={[]} today="2026-10-26" />);
    expect((screen.getByLabelText(/radius/i) as HTMLInputElement).value).toBe('100');
  });
  it('K10 empty state only suggests tabs that have events', () => {
    // stage 8: a first visit now opens the first non-empty tab, so pin the (empty) Near me tab as saved
    localStorage.setItem('hackathon-hub:mode', JSON.stringify({ tab: 'near' }));
    render(<App today="2026-10-26" events={[ev({ id: 'o', title: 'World Only', country: null })]} />);
    const status = within(screen.getByRole('status'));
    expect(status.getByRole('button', { name: /online worldwide/i })).toBeTruthy();
    expect(status.queryByRole('button', { name: /online in sa/i })).toBeNull();
  });
  it('K5 a 30 km radius around Johannesburg excludes Pretoria (~54 km); 0 km keeps the same city', () => {
    const list = [ev({ id: 'pta', mode: 'in-person', city: 'Pretoria' }), ev({ id: 'jhb', mode: 'in-person', city: 'Johannesburg' })];
    expect(nearMe(list, { city: 'Johannesburg', radiusKm: 30 }).map((e) => e.id)).toEqual(['jhb']);
    expect(nearMe(list, { city: 'Johannesburg', radiusKm: 0 }).map((e) => e.id)).toEqual(['jhb']);
  });
  it('K4b short titles are not merged by containment', () => {
    const out = dedupe([ev({ id: 'a', title: 'Hack', url: 'https://a.example/' }), ev({ id: 'b', title: 'Hack Day Durban', url: 'https://b.example/' })]);
    expect(out).toHaveLength(2);
  });
  it('K12 normalise lowercases, trims and dedupes tags', () => {
    expect(normalise(ev({ tags: [' AI ', 'ai', 'Web'] })).tags).toEqual(['ai', 'web']);
  });
});
