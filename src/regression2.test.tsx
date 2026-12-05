// @vitest-environment jsdom
// Killer tests for mutants that survived the stage 11-15 suite. Lives at src/regression2.test.tsx.
import { SITE_NAME, TAGLINE } from './lib/site';
// @ts-ignore no @types/node in this project
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
// @ts-ignore no @types/node in this project
import { spawnSync } from 'node:child_process';
// @ts-ignore no @types/node in this project
import { tmpdir } from 'node:os';
// @ts-ignore no @types/node in this project
import { join, resolve } from 'node:path';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractCandidate } from '../scripts/linkedin/extract';
import { jsonLdSource } from '../scripts/scrape/jsonld';
import { devEvents, mlhEvents, zindi } from '../scripts/scrape/more';
import { prune } from '../scripts/scrape/pipeline';
import type { Event } from './lib/events';
import { EMPTY_FORM, checkForm } from './lib/submit';
import Root from './Root';

const proc = (globalThis as any).process;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.location.hash = '';
});

// A competition with no hackathon word in its title, as Zindi lists them (JSON-LD form for the generic sources).
const competitionPage = `<script type="application/ld+json">${JSON.stringify({
  '@type': 'Event', name: 'Predict Maize Yield', url: 'https://zindi.africa/competitions/predict-maize-yield',
  startDate: '2026-11-01T00:00:00+00:00', endDate: '2026-12-15T23:59:00+00:00',
  eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode', location: { '@type': 'VirtualLocation', url: 'https://zindi.africa' },
})}</script>`;
// The same competition as the Zindi API returns it.
const zindiApiPage = {
  data: [{ id: 123, title: 'Predict Maize Yield', kind: 'competition', open: true, start_time: '2026-11-01T00:00:00Z', end_time: '2026-12-15T23:59:00Z', reward: '$10 000 USD', is_access_restricted: false, secret_code_required: false, organization: 'Zindi' }],
};

// MLH now ships its events as JSON in <script data-page="app">.
const mlhPage = (...events: [name: string, location: string][]) => `<script data-page="app" type="application/json">${JSON.stringify({
  props: {
    upcomingEvents: events.map(([name, location], i) => ({
      id: i, slug: name.toLowerCase().replace(/\W+/g, '-'), name, startsAt: '2026-11-14T00:00:00Z', endsAt: '2026-11-15T00:00:00Z',
      url: `/events/${i}/prizes`, websiteUrl: null, location, formatType: 'physical', venueAddress: null,
    })),
  },
})}</script>`;

const scraped = (o: Partial<Event>): Event => ({
  id: 'x', title: 'Old Hack', organiser: 'o', kind: 'hackathon', mode: 'online', country: null,
  start: '2026-10-01', end: '2026-10-05', url: 'https://old.example.com/', tags: [], source: 'mlh', verified: false, dates_estimated: false, ...o,
});

describe('regression2: linkedin extractCandidate', () => {
  it('infers the year from the clock for a missing year (stage 18)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-03-01T12:00:00Z'));
    vi.resetModules(); // re-evaluate module-level constants under the fake clock
    const fresh = await import('../scripts/linkedin/extract');
    expect(fresh.extractCandidate('Durban Hackathon on 3 Dec')?.dates).toEqual(['2027-12-03']);
    expect(extractCandidate('Durban Hackathon on 3 Dec')?.dates).toEqual(['2027-12-03']);
  });
});

describe('regression2: scrape sources', () => {
  it('the zindi source keeps competitions without a hackathon keyword', () => {
    expect(zindi.parse([zindiApiPage]).map((e) => e.title)).toEqual(['Predict Maize Yield']);
  });

  it('other JSON-LD sources (dev.events, generic) still apply the relevance test', () => {
    expect(devEvents.parse([competitionPage])).toEqual([]);
    expect(jsonLdSource({ name: 'sites', searchUrls: [] }).parse([competitionPage])).toEqual([]);
  });

  it('mlh keeps an in-person SA event identified only by city/province', () => {
    const html = mlhPage(['Joburg Hack', 'Johannesburg, Gauteng'], ['Lagos Hack', 'Lagos, Nigeria']);
    expect(mlhEvents(html).map((e) => [e.title, e.city, e.country])).toEqual([['Joburg Hack', 'Johannesburg', 'ZA']]);
  });

  it('prune removes stale unverified entries from the new scrapers', () => {
    const today = '2026-11-01';
    const kept = prune(['mlh', 'zindi', 'dev.events', 'sites'].map((source) => scraped({ id: source, source })), today);
    expect(kept).toEqual([]);
  });
});

describe('regression2: submit form', () => {
  it('rejects a javascript: link that merely contains http:// later on', () => {
    const good = { ...EMPTY_FORM, title: 'T', organiser: 'O', start: '2026-11-14', end: '2026-11-15' };
    expect(checkForm({ ...good, url: 'https://ok.example.com/' }).url).toBeUndefined();
    expect(checkForm({ ...good, url: 'javascript:alert(1)//https://x.example.com' }).url).toBeTruthy();
  });
});

describe('regression2: hash routing', () => {
  it('switches page when the hash changes after the first render', () => {
    window.location.hash = '#/about';
    render(<Root />);
    expect(screen.getByRole('heading', { name: 'About Hackathon Hub' })).toBeTruthy();
    act(() => {
      window.location.hash = '#/submit';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.getByRole('heading', { name: 'Submit an event' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'About Hackathon Hub' })).toBeNull();
  });

  it('sets the Submit page title and the skip link moves focus to main', () => {
    window.location.hash = '#/submit';
    render(<Root />);
    expect(document.title).toBe('Submit an event | Hackathon Hub South Africa');
    act(() => {
      screen.getByRole('link', { name: 'Skip to content' }).click();
    });
    expect(document.activeElement).toBe(document.querySelector('main'));
  });

  it('an unknown hash shows the events page, not About or Submit', () => {
    window.location.hash = '#/nope';
    render(<Root />);
    expect(screen.getByRole('link', { name: 'Events' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('heading', { name: 'About Hackathon Hub' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Submit an event' })).toBeNull();
    expect(document.title).toBe(`${SITE_NAME}: ${TAGLINE}`);
  });
});

describe('regression2: npm run review', () => {
  it('reject marks the queued item rejected and leaves events.json alone', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hh-review-'));
    try {
      mkdirSync(join(dir, 'data', 'review'), { recursive: true });
      const events = '{\n  "_note": "t",\n  "events": [\n  ]\n}\n';
      writeFileSync(join(dir, 'data', 'events.json'), events);
      writeFileSync(join(dir, 'data', 'review', 'linkedin.json'), JSON.stringify({
        candidates: [{ name: 'Durban Hackathon', dates: ['2026-12-03'], city: 'Durban', province: 'KwaZulu-Natal', southAfrica: true, text: 'Durban Hackathon on 3 Dec', link: 'https://www.linkedin.com/feed/update/urn:li:activity:9/' }],
      }));
      const r = spawnSync(proc.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('scripts/review/index.ts')], {
        cwd: dir, input: 'r\n', encoding: 'utf8', timeout: 60000,
      });
      expect(r.status, r.stderr).toBe(0);
      const queue = JSON.parse(readFileSync(join(dir, 'data', 'review', 'linkedin.json'), 'utf8'));
      expect(queue.candidates[0].status).toBe('rejected');
      expect(readFileSync(join(dir, 'data', 'events.json'), 'utf8')).toBe(events);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});
