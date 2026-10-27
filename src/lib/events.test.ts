import { describe, expect, it, vi } from 'vitest';
import { toMs } from './dates';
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

  it('treats a date-only end as the end of that day', () => {
    expect(validateEvent(ev({ start: '2026-11-10T09:00:00+02:00', end: '2026-11-10' })).id).toBe('x');
  });

  it.each(['November 10, 2026', '2026/11/10', '10 Nov 2026', '2026-11-10 09:00', '2026-13-45'])(
    'rejects non-ISO start %s',
    (start) => {
      expect(() => validateEvent(ev({ start }))).toThrow('bad start');
    },
  );

  it('validates timezone', () => {
    expect(validateEvent(ev({ timezone: 'America/Anchorage' })).id).toBe('x');
    expect(() => validateEvent(ev({ timezone: 'Mars/Olympus' }))).toThrow('bad timezone');
    expect(() => validateEvent(ev({ timezone: 5 }))).toThrow('bad timezone');
  });

  it.each(['city', 'province', 'venue', 'prize', 'notes'])('%s must be a non-empty string, null or absent', (f) => {
    expect(() => validateEvent(ev({ [f]: 123 }))).toThrow(`invalid event x: bad ${f}`);
    expect(() => validateEvent(ev({ [f]: '' }))).toThrow(`bad ${f}`);
    expect(validateEvent(ev({ [f]: null })).id).toBe('x');
    expect(validateEvent(ev({ [f]: 'ok' })).id).toBe('x');
  });

  it('requires an uppercase country code', () => {
    expect(() => validateEvent(ev({ country: 'za' }))).toThrow('bad country');
    expect(() => validateEvent(ev({ country: 'ZAF' }))).toThrow('bad country');
    expect(validateEvent(ev({ country: null })).id).toBe('x');
  });

  it.each(['2026-02-30', '2026-04-31', '2026-02-29T10:00:00Z'])('rejects impossible date %s', (start) => {
    expect(() => validateEvent(ev({ start, end: '2026-12-01' }))).toThrow('bad start');
  });

  it('gives a normal warning for a lowercase t separator instead of crashing', () => {
    expect(() => validateEvent(ev({ start: '2026-11-01t09:00:00Z' }))).toThrow('invalid event x: bad start');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parseEvents([ev({ end: '2026-11-02t09:00:00Z' })], new Date('2026-10-26T08:00:00Z'))).toEqual([]);
    expect(warn.mock.calls[0][0]).toContain('invalid event x: bad end');
    warn.mockRestore();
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

  it('skips invalid entries with a warning instead of throwing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const out = parseEvents([ev({ id: 'bad', kind: 'nope' }), ev({ id: 'ok', start: '2026-11-06', end: '2026-11-07' })], now);
    expect(out.map((e) => e.id)).toEqual(['ok']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('invalid event bad: bad kind'));
    warn.mockRestore();
  });

  it('keeps an event that ends 22:00 in New York on 5 Nov (03:00 SAST on 6 Nov) until 6 Nov', () => {
    const e = ev({ id: 'ny', start: '2026-11-05T09:00:00-05:00', end: '2026-11-05T22:00:00-05:00' });
    expect(parseEvents([e], new Date('2026-11-06T01:30:00Z')).map((x) => x.id)).toEqual(['ny']); // 03:30 SAST 6 Nov
    expect(parseEvents([e], new Date('2026-11-06T22:30:00Z'))).toEqual([]); // 00:30 SAST 7 Nov
  });

  it('treats an offset-less end as wall time in the event timezone', () => {
    const e = ev({ id: 'w', timezone: 'America/New_York', start: '2026-11-05T09:00:00', end: '2026-11-05T22:00:00' });
    expect(parseEvents([e], new Date('2026-11-06T01:30:00Z')).map((x) => x.id)).toEqual(['w']);
  });

  it('sorts by instant, not by string', () => {
    const out = parseEvents(
      [
        ev({ id: 'late', start: '2026-11-10T09:00:00-05:00', end: '2026-11-10T10:00:00-05:00' }), // 16:00 SAST
        ev({ id: 'early', start: '2026-11-10T12:00:00+02:00', end: '2026-11-10T13:00:00+02:00' }),
      ],
      now,
    );
    expect(out.map((e) => e.id)).toEqual(['early', 'late']);
  });
});

describe('loadEvents (data/events.json)', () => {
  it('loads and validates the real data, sorted, none already ended', () => {
    const now = new Date('2026-10-26T08:00:00Z');
    const events = loadEvents(now);
    expect(events.length).toBeGreaterThan(0);
    const starts = events.map((e) => toMs(e.start, e.timezone));
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(events.every((e) => todayInSA(new Date(toMs(e.end, e.timezone, true))) >= '2026-10-26')).toBe(true);
  });
});
