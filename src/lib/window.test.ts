// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import App from '../App';
import { extractCandidate } from '../../scripts/linkedin/extract';
import { prune } from '../../scripts/scrape/pipeline';
import { todayInSA } from './dates';
import type { Event } from './events';
import { splitSections, windowEnd } from './view';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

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

describe('windowEnd', () => {
  it('is the same day one year later', () => {
    expect(windowEnd('2026-11-04')).toBe('2027-11-04');
    expect(windowEnd('2026-12-31')).toBe('2027-12-31');
    expect(windowEnd('2027-01-01')).toBe('2028-01-01');
  });
  it('clamps 29 Feb to 28 Feb', () => {
    expect(windowEnd('2028-02-29')).toBe('2029-02-28');
  });
});

describe('rolling window', () => {
  const at = (start: string) => splitSections([ev({ id: start, start, end: start })], '2026-11-04');
  it('keeps events up to and including the window end', () => {
    expect(at('2027-03-01').upcoming).toHaveLength(1);
    expect(at('2027-11-04').upcoming).toHaveLength(1);
    expect(at('2027-11-05').upcoming).toHaveLength(0);
  });

  it('rolls over from 31 Dec to 1 Jan (SAST is already 2027 at 22:30Z)', () => {
    vi.useFakeTimers();
    vi.setSystemTime('2026-12-31T22:30:00Z');
    const today = todayInSA();
    expect(today).toBe('2027-01-01');
    const { now } = splitSections(
      [ev({ id: 'old', start: '2026-12-31', end: '2026-12-31' }), ev({ id: 'new', start: '2027-01-01', end: '2027-01-01' })],
      today,
    );
    expect(now.map((e) => e.id)).toEqual(['new']);
    expect(windowEnd(today)).toBe('2028-01-01');
    const kept = prune(
      [
        ev({ id: 'in', source: 'devpost.com', verified: false, start: '2027-06-01', end: '2027-06-02' }),
        ev({ id: 'gone', source: 'devpost.com', verified: false, start: '2026-12-30', end: '2026-12-31' }),
      ],
      today,
    );
    expect(kept.map((e) => e.id)).toEqual(['in']);
  });

  it('App shows a 2027 event in January 2027 and a header without a year', () => {
    localStorage.setItem('hackathon-hub:mode', JSON.stringify({ tab: 'sa' })); // stage 22: first visit opens This week, so pin the old tab
    const { container, getByText } = render(
      createElement(App, { today: '2027-01-01', events: [ev({ id: 'f', title: 'Feb Hack', start: '2027-02-10', end: '2027-02-11' })] }),
    );
    expect(getByText('Feb Hack')).toBeTruthy();
    expect(container.querySelector('.meta')?.textContent).not.toMatch(/20\d\d/);
  });
});

describe('extractor years', () => {
  const dates = (text: string, today: string) => extractCandidate(`Hackathon ${text}`, today);
  it('rolls a year-less date into next year', () => {
    expect(dates('10 Jan', '2026-12-20')?.dates).toEqual(['2027-01-10']);
    expect(dates('14 May', '2026-11-04')?.dates).toEqual(['2027-05-14']);
  });
  it('keeps a recent date in the current year and flags it past', () => {
    const a = dates('28 Dec', '2027-01-05');
    expect(a?.dates).toEqual(['2026-12-28']);
    expect(a?.past).toBe(true);
    const b = dates('14 Oct', '2026-11-04');
    expect(b?.dates).toEqual(['2026-10-14']);
    expect(b?.past).toBe(true);
  });
  it('uses the first day year for a range, but the end wraps to the next year', () => {
    expect(dates('14-16 Nov', '2026-11-04')?.dates).toEqual(['2026-11-14', '2026-11-16']);
    expect(dates('30 Dec - 2 Jan', '2026-11-04')?.dates).toEqual(['2026-12-30', '2027-01-02']);
  });
  it('keeps a written year as written', () => {
    expect(dates('14 November 2025', '2026-11-04')?.dates).toEqual(['2025-11-14']);
  });
});
