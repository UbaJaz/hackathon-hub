// @vitest-environment jsdom
// Stage 20: registration deadlines and add-to-calendar links.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractCandidate } from '../scripts/linkedin/extract';
import EventCard from './components/EventCard';
import { googleCalendarUrl } from './lib/calendar';
import { parseEvents, validateEvent, type Event } from './lib/events';
import { EMPTY_FORM, submissionJson } from './lib/submit';
import { Submit } from './pages';

afterEach(cleanup);

const ev = (o: Partial<Event> = {}): Event => ({
  id: 'e1', title: 'Cape Hack', organiser: 'UCT', kind: 'hackathon', mode: 'online', country: 'ZA',
  start: '2026-11-14', end: '2026-11-15', url: 'https://uct.ac.za/hack', tags: [], source: 's', verified: true,
  dates_estimated: false, ...o,
});
const card = (e: Event, today = '2026-11-04') => render(<ul><EventCard event={e} today={today} /></ul>);
const params = (href: string) => new URL(href).searchParams;

describe('registration_closes validation', () => {
  it('accepts a valid date, null and absent; equal to the end day is fine', () => {
    expect(validateEvent(ev({ registration_closes: '2026-11-10' })).registration_closes).toBe('2026-11-10');
    expect(() => validateEvent(ev({ registration_closes: '2026-11-15' }))).not.toThrow();
    expect(() => validateEvent(ev({ registration_closes: null }))).not.toThrow();
    expect(() => validateEvent(ev())).not.toThrow();
  });

  it.each(['10 Nov 2026', '2026-11-1', '2026-02-30', '2026-11-10T09:00', 5, ''])('rejects %j', (bad) => {
    expect(() => validateEvent(ev({ registration_closes: bad as string }))).toThrow('invalid event e1: bad registration_closes');
  });

  it('rejects a date after the event ends, with the usual warning when loading', () => {
    expect(() => validateEvent(ev({ registration_closes: '2026-11-16' }))).toThrow('bad registration_closes');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parseEvents([ev({ registration_closes: '2026-11-16' })], new Date('2026-11-04T10:00:00Z'))).toEqual([]);
    expect(warn).toHaveBeenCalledWith('skipping event: invalid event e1: bad registration_closes');
    warn.mockRestore();
  });
});

describe('registration badges', () => {
  it('shows the date and Closing soon on day 7 but not on day 8', () => {
    card(ev({ registration_closes: '2026-11-11' }));
    expect(screen.getByText('Closing soon')).toBeTruthy();
    expect(screen.getByText('Registration closes 11 Nov 2026')).toBeTruthy();
    cleanup();
    card(ev({ registration_closes: '2026-11-12' }));
    expect(screen.queryByText('Closing soon')).toBeNull();
    expect(screen.getByText('Registration closes 12 Nov 2026')).toBeTruthy();
  });

  it('shows Closing soon on the day itself and Registration closed the day after', () => {
    card(ev({ registration_closes: '2026-11-04' }));
    expect(screen.getByText('Closing soon')).toBeTruthy();
    expect(screen.queryByText('Registration closed')).toBeNull();
    cleanup();
    card(ev({ registration_closes: '2026-11-03' }));
    expect(screen.getByText('Registration closed')).toBeTruthy();
    expect(screen.queryByText('Closing soon')).toBeNull();
  });

  it('shows nothing extra when the field is absent or null', () => {
    card(ev());
    card(ev({ id: 'e2', registration_closes: null }));
    expect(screen.queryByText(/Registration|Closing soon/)).toBeNull();
  });
});

describe('googleCalendarUrl', () => {
  it('makes an all-day entry with an exclusive end for a date-only event ending 31 Dec', () => {
    const { label, href } = googleCalendarUrl(ev({ start: '2026-12-30', end: '2026-12-31' }), '2026-11-04');
    expect(label).toBe('Add to calendar');
    expect(href.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE&')).toBe(true);
    expect(params(href).get('dates')).toBe('20261230/20270101');
    expect(params(href).get('details')).toBe('https://uct.ac.za/hack');
    expect(params(href).get('location')).toBe('Online');
  });

  it('converts a New York datetime event to UTC and joins the location', () => {
    const { href } = googleCalendarUrl(
      ev({ mode: 'in-person', start: '2026-11-14T09:00:00', end: '2026-11-14T17:00:00', timezone: 'America/New_York', venue: 'Wits', city: 'Johannesburg', province: 'Gauteng' }),
      '2026-11-04',
    );
    expect(params(href).get('dates')).toBe('20261114T140000Z/20261114T220000Z');
    expect(params(href).get('location')).toBe('Wits, Johannesburg, Gauteng, ZA');
  });

  it('encodes & in the title', () => {
    const { href } = googleCalendarUrl(ev({ title: 'R&D Hack' }), '2026-11-04');
    expect(href).not.toContain('R&D');
    expect(params(href).get('text')).toBe('R&D Hack');
  });

  it('is a reminder on the deadline while it is still ahead, the event itself once it has passed', () => {
    const e = ev({ registration_closes: '2026-11-10' });
    const r = googleCalendarUrl(e, '2026-11-10');
    expect(r.label).toBe('Remind me to register');
    expect(params(r.href).get('dates')).toBe('20261110/20261111');
    expect(googleCalendarUrl(e, '2026-11-11')).toMatchObject({ label: 'Add to calendar' });
    expect(params(googleCalendarUrl(e, '2026-11-11').href).get('dates')).toBe('20261114/20261116');
  });

  it('is rendered on the card in a new tab with rel=noopener', () => {
    card(ev({ registration_closes: '2026-11-10' }));
    const a = screen.getByRole('link', { name: /^Remind me to register/ });
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener');
    expect(a.getAttribute('href')).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?/);
  });
});

describe('submit form and LinkedIn extraction carry registration_closes', () => {
  it('submissionJson has the date, or null when blank', () => {
    expect(JSON.parse(submissionJson({ ...EMPTY_FORM, registration_closes: '2026-11-10' })).registration_closes).toBe('2026-11-10');
    expect(JSON.parse(submissionJson(EMPTY_FORM)).registration_closes).toBeNull();
  });

  it('the form has the field, rejects a date after the end, and puts it in the mailto body', () => {
    render(<Submit email="team@example.com" repo="" />);
    const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fill(/^Event name/, 'Cape Hack');
    fill(/^Organiser/, 'UCT');
    fill(/^Start date/, '2026-11-14');
    fill(/^End date/, '2026-11-15');
    fill(/^Link to the event page/, 'https://uct.ac.za/hack');
    fill(/^Registration closes/, '2026-11-16');
    const submit = () => fireEvent.submit(screen.getByRole('button', { name: 'Prepare submission' }).closest('form')!);
    submit();
    expect(screen.getByRole('alert')).toBeTruthy();
    fill(/^Registration closes/, '2026-11-10');
    submit();
    const href = screen.getByRole('link', { name: 'Send by email' }).getAttribute('href')!;
    expect(decodeURIComponent(href)).toContain('"registration_closes":"2026-11-10"');
  });

  it("extracts the date after a deadline word and keeps the event dates ('Applications close 30 September ...')", () => {
    const c = extractCandidate('Wits Hackathon! Applications close 30 September ... 14-15 November', '2026-09-01')!;
    expect(c.dates).toEqual(['2026-11-14', '2026-11-15']);
    expect(c.registration_closes).toBe('2026-09-30');
    expect(extractCandidate('Wits Hackathon on 14-15 November', '2026-09-01')).not.toHaveProperty('registration_closes');
  });
});
