// @vitest-environment jsdom
// Stage 19: WhatsApp share links, referrer policy and cookieless click counts.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EventCard from './components/EventCard';
import type { Event } from './lib/events';
import { goatcounterUrl, loadGoatCounter, track } from './lib/track';
import { formatRange } from './lib/view';
import { About } from './pages';
import Root from './Root';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  delete window.goatcounter;
  document.head.querySelectorAll('script').forEach((s) => s.remove());
  window.location.hash = '';
});

const ev = (o: Partial<Event> = {}): Event => ({
  id: 'e1', title: 'Cape Hack', organiser: 'UCT', kind: 'hackathon', mode: 'online', country: 'ZA',
  start: '2026-11-14', end: '2026-11-15', url: 'https://uct.ac.za/hack', tags: [], source: 's', verified: true,
  dates_estimated: false, ...o,
});
const card = (e: Event) => render(<ul><EventCard event={e} today="2026-11-04" /></ul>);
const shareText = (a: HTMLElement) => decodeURIComponent(a.getAttribute('href')!.replace('https://wa.me/?text=', ''));

describe('WhatsApp share link', () => {
  it('has the accessible name, new tab and noopener', () => {
    card(ev());
    const a = screen.getByRole('link', { name: 'Share on WhatsApp: Cape Hack (opens in a new tab)' });
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener');
    expect(shareText(a)).toBe(`Cape Hack (${formatRange(ev())}) https://uct.ac.za/hack`);
  });

  it('encodes &, #, quotes and emoji', () => {
    const title = 'R&D #1 "Quoted" \'Hack\' 🚀';
    card(ev({ title, url: 'https://x.example/a?b=1&c=2#top' }));
    const a = screen.getByRole('link', { name: `Share on WhatsApp: ${title} (opens in a new tab)` });
    const href = a.getAttribute('href')!;
    expect(href.startsWith('https://wa.me/?text=')).toBe(true);
    expect(href.slice('https://wa.me/?text='.length)).not.toMatch(/[&# "🚀]/);
    expect(shareText(a)).toBe(`${title} (${formatRange(ev())}) https://x.example/a?b=1&c=2#top`);
  });

  it('adds a second line when VITE_SITE_URL is set (https only)', () => {
    vi.stubEnv('VITE_SITE_URL', 'https://hub.example.co.za');
    card(ev());
    expect(shareText(screen.getByRole('link', { name: /Share/ }))).toMatch(/\nMore Cape Town tech & science events: https:\/\/hub\.example\.co\.za$/);
    cleanup();
    vi.stubEnv('VITE_SITE_URL', 'http://insecure.example');
    card(ev());
    expect(shareText(screen.getByRole('link', { name: /Share/ }))).not.toContain('More SA hackathons');
  });

  it('event link keeps the hub as referrer (noopener only)', () => {
    card(ev());
    expect(screen.getByRole('link', { name: /View event/ }).getAttribute('rel')).toBe('noopener');
  });
});

describe('track', () => {
  it('is a no-op without GoatCounter, with both env vars missing', () => {
    expect(() => track('x', true)).not.toThrow();
    expect(goatcounterUrl()).toBe('');
    card(ev());
    expect(fireEvent.click(screen.getByRole('link', { name: /View event/ }))).toBe(true);
  });

  it('sends ZA and non-ZA click paths and share paths, without preventing navigation', () => {
    const count = vi.fn();
    window.goatcounter = { count };
    card(ev({ id: 'za1' }));
    expect(fireEvent.click(screen.getByRole('link', { name: /View event/ }))).toBe(true);
    expect(count).toHaveBeenLastCalledWith({ path: 'click-za-za1', event: true });
    cleanup();
    card(ev({ id: 'w1', country: null }));
    fireEvent.click(screen.getByRole('link', { name: /View event/ }));
    expect(count).toHaveBeenLastCalledWith({ path: 'click-w1', event: true });
    expect(fireEvent.click(screen.getByRole('link', { name: /Share/ }))).toBe(true);
    expect(count).toHaveBeenLastCalledWith({ path: 'share-w1', event: true });
  });

  it('a throwing goatcounter.count does not break the click', () => {
    window.goatcounter = { count: () => { throw new Error('blocked'); } };
    card(ev());
    expect(() => fireEvent.click(screen.getByRole('link', { name: /View event/ }))).not.toThrow();
    expect(fireEvent.click(screen.getByRole('link', { name: /Share/ }))).toBe(true);
  });

  it('Root counts the route on load and on each hashchange', () => {
    const count = vi.fn();
    window.goatcounter = { count };
    render(<Root />);
    expect(count).toHaveBeenLastCalledWith({ path: '/#/', event: false });
    act(() => {
      window.location.hash = '#/about';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(count).toHaveBeenLastCalledWith({ path: '/#/about', event: false });
  });
});

describe('loadGoatCounter', () => {
  it('sets no_onload but adds no script when the url is missing or invalid', () => {
    for (const bad of [undefined, 'http://x.goatcounter.com', 'https://evil.com', 'https://x.goatcounter.com/path', 'https://X.goatcounter.com']) {
      if (bad) vi.stubEnv('VITE_GOATCOUNTER_URL', bad);
      loadGoatCounter();
      expect(window.goatcounter).toEqual({ no_onload: true });
      expect(document.querySelector('script')).toBeNull();
    }
  });

  it('adds the async script for a valid goatcounter.com url', () => {
    vi.stubEnv('VITE_GOATCOUNTER_URL', 'https://hub-za.goatcounter.com');
    loadGoatCounter();
    const s = document.querySelector('script')!;
    expect(s.src).toBe('https://gc.zgo.at/count.js');
    expect(s.async).toBe(true);
    expect(s.dataset.goatcounter).toBe('https://hub-za.goatcounter.com/count');
  });

  it('counts views made before count.js loads (the landing page) once it loads', () => {
    vi.stubEnv('VITE_GOATCOUNTER_URL', 'https://hub-za.goatcounter.com');
    loadGoatCounter();
    track('/#/');
    const count = vi.fn();
    window.goatcounter!.count = count;
    document.querySelector('script')!.dispatchEvent(new Event('load'));
    expect(count).toHaveBeenCalledWith({ path: '/#/', event: false });
    track('/#/about');
    expect(count).toHaveBeenCalledTimes(2);
  });
});

describe('About analytics line', () => {
  const line = /We count page views and link clicks without cookies or personal information \(GoatCounter\)\./;
  it('shows only when analytics is configured', () => {
    render(<About />);
    expect(screen.queryByText(line)).toBeNull();
    cleanup();
    vi.stubEnv('VITE_GOATCOUNTER_URL', 'https://hub-za.goatcounter.com');
    render(<About />);
    expect(screen.getByText(line)).toBeTruthy();
  });
});
