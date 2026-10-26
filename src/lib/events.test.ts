import { describe, expect, it } from 'vitest';
import { loadEvents, parseEvents, todayInSA, validateEvent } from './events';

const base = {
  id: 'x',
  title: 'X Hack',
  organiser: 'Org',
  kind: 'hackathon',
  mode: 'online',
  country: 'ZA',
  start: '2026-11-01',
  end: '2026-11-02',
  url: 'https://example.com',
  tags: ['ai'],
  source: 'test',
  verified: true,
  dates_estimated: false,
};
const ev = (over: Record<string, unknown> = {}) => ({ ...base, ...over });

describe('validateEvent', () => {
  it('accepts a valid event', () => {
    expect(validateEvent(base).id).toBe('x');
  });

  it.each([
    ['title', { title: '' }],
    ['kind', { kind: 'party' }],
    ['mode', { mode: 'remote' }],
    ['start', { start: 'soon' }],
    ['end (before start)', { end: '2026-10-01' }],
    ['url', { url: 'ftp://x' }],
    ['tags', { tags: 'ai' }],
    ['verified', { verified: 'yes' }],
    ['dates_estimated', { dates_estimated: undefined }],
  ])('rejects bad %s', (field, over) => {
    expect(() => validateEvent(ev(over))).toThrow(`invalid event x: bad ${field}`);
  });

  it('rejects non-objects', () => {
    expect(() => validateEvent(null)).toThrow('bad object');
  });
});

describe('parseEvents', () => {
  const now = new Date('2026-11-05T10:00:00Z');

  it('drops events that ended before today and keeps ones ending today', () => {
    const out = parseEvents(
      [ev({ id: 'past', end: '2026-11-04' }), ev({ id: 'today', start: '2026-11-05', end: '2026-11-05' })],
      now,
    );
    expect(out.map((e) => e.id)).toEqual(['today']);
  });

  it('uses the SA date: 23:30 UTC is already tomorrow in SAST', () => {
    const late = new Date('2026-11-05T23:30:00Z');
    expect(todayInSA(late)).toBe('2026-11-06');
    expect(parseEvents([ev({ end: '2026-11-05' })], late)).toEqual([]);
  });

  it('sorts by start date, then end date', () => {
    const out = parseEvents(
      [
        ev({ id: 'c', start: '2026-12-01', end: '2026-12-02' }),
        ev({ id: 'b', start: '2026-11-10', end: '2026-11-20' }),
        ev({ id: 'a', start: '2026-11-10', end: '2026-11-12' }),
      ],
      now,
    );
    expect(out.map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('throws on an invalid entry', () => {
    expect(() => parseEvents([ev({ kind: 'nope' })], now)).toThrow('bad kind');
  });
});

describe('loadEvents (data/events.json)', () => {
  it('loads and validates the real data, sorted, none already ended', () => {
    const now = new Date('2026-10-26T08:00:00Z');
    const events = loadEvents(now);
    expect(events.length).toBeGreaterThan(20);
    const starts = events.map((e) => Date.parse(e.start));
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(events.every((e) => e.end >= '2026-10-26')).toBe(true);
  });
});
