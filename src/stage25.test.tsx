// @vitest-environment jsdom
// Stage 25: This week / Still running split, empty states, link names, track route filter.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import Root from './Root';
import EventCard from './components/EventCard';
import type { Event } from './lib/events';
import { loadGoatCounter, track } from './lib/track';
import { ogPlugin } from '../vite.og';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  delete window.goatcounter;
  window.location.hash = '';
});

const ev = (o: Partial<Event>): Event => ({
  id: 'e1', title: 'Cape Hack', organiser: 'UCT', kind: 'hackathon', mode: 'in-person', city: 'Cape Town', province: 'Western Cape',
  country: 'ZA', start: '2026-12-08', end: '2026-12-08', url: 'https://uct.ac.za/h', tags: [], source: 's', verified: true,
  dates_estimated: false, ...o,
});
const TODAY = '2026-12-07'; // Monday

describe('This week view', () => {
  it('tab count equals the This week list; a long-running event is under Still running', () => {
    const events = [
      ev({ id: 'a', title: 'Soon Hack' }),
      ev({ id: 'b', title: 'Long Challenge', mode: 'online', start: '2026-11-01', end: '2027-01-20' }),
      ev({ id: 'c', title: 'Later Hack', start: '2026-12-20', end: '2026-12-20' }),
    ];
    render(<App events={events} today={TODAY} />);
    const h = (n: string) => screen.getByRole('heading', { level: 2, name: new RegExp(n) }).closest('section')!;
    expect(within(h('This week')).getAllByRole('heading', { level: 3 }).map((x) => x.textContent)).toEqual(['Soon Hack']);
    expect(within(h('Still running')).getByText('Long Challenge')).toBeTruthy();
    expect(within(h('This week')).queryByText('Long Challenge')).toBeNull();
    expect(screen.getByRole('button', { name: 'This week (1)' })).toBeTruthy();
  });

  it('empty sections link to the submit page', () => {
    render(<App events={[ev({ id: 'a' })]} today={TODAY} />);
    const later = screen.getByRole('heading', { level: 2, name: /Later in Cape Town/ }).closest('section')!;
    expect(within(later).getByText(/No Cape Town events listed yet/)).toBeTruthy();
    expect(within(later).getByRole('link', { name: 'Know one? Submit it' }).getAttribute('href')).toBe('#/submit');
  });

  it('the share link name starts with its visible text', () => {
    render(<ul><EventCard event={ev({})} today={TODAY} /></ul>);
    const a = screen.getByRole('link', { name: /^Share on WhatsApp/ });
    expect(a.textContent!.startsWith('Share on WhatsApp')).toBe(true);
    expect(a.hasAttribute('aria-label')).toBe(false);
  });
});

describe('og plugin', () => {
  const run = (img: boolean) => (ogPlugin('https://hub.example.co.za', img).transformIndexHtml as (h: string) => string)('<head><title></title></head>');
  it('with og.png: image tags and a large card', () => {
    const o = run(true);
    expect(o).toContain('og:image"');
    expect(o).toContain('summary_large_image');
    expect(o).toContain('<title>Hackathon Hub South Africa: ');
  });
  it('without og.png: no image tags and a summary card', () => {
    const o = run(false);
    expect(o).not.toContain('og:image');
    expect(o).toContain('content="summary"');
    expect(o).toContain('og:url');
  });
});

describe('track', () => {
  it('counts an unknown hash as #/', () => {
    const count = vi.fn();
    window.goatcounter = { count };
    window.location.hash = '#access_token=abc';
    render(<Root />);
    expect(count).toHaveBeenCalledWith({ path: '/#/', event: false });
    expect(JSON.stringify(count.mock.calls)).not.toContain('access_token');
  });
  it('caps the pending queue at 20', () => {
    vi.stubEnv('VITE_GOATCOUNTER_URL', 'https://x.goatcounter.com');
    loadGoatCounter();
    for (let i = 0; i < 30; i++) track(`/p${i}`);
    const count = vi.fn();
    window.goatcounter = { count };
    document.head.querySelector('script')!.dispatchEvent(new Event('load'));
    expect(count).toHaveBeenCalledTimes(20);
    document.head.querySelectorAll('script').forEach((s) => s.remove());
  });
});
