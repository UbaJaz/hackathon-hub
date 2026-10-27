import { describe, expect, it } from 'vitest';
import type { Event } from './events';
import { haversineKm, nearMe, onlineSouthAfrica, onlineWorldwide, saFriendly } from './modes';
import { CITIES, PROVINCES, findCity, findProvince } from './places';

const ev = (o: Partial<Event>): Event => ({
  id: 'x',
  title: 'X',
  organiser: 'O',
  kind: 'hackathon',
  mode: 'online',
  country: null,
  start: '2026-11-10',
  end: '2026-11-10',
  url: 'https://example.com',
  tags: [],
  source: 't',
  verified: true,
  dates_estimated: false,
  ...o,
});

describe('places', () => {
  it('has 9 provinces and ~40 cities, each in a known province', () => {
    expect(PROVINCES).toHaveLength(9);
    expect(CITIES.length).toBeGreaterThanOrEqual(38);
    for (const c of CITIES) expect(PROVINCES).toContain(c.province);
    for (const p of PROVINCES) expect(CITIES.some((c) => c.province === p)).toBe(true);
  });
  it('looks up names case-insensitively and by alias', () => {
    expect(findCity('cape town')?.province).toBe('Western Cape');
    expect(findCity('Port Elizabeth')?.name).toBe('Gqeberha');
    expect(findCity(null)).toBeUndefined();
    const suburbs: Record<string, string[]> = {
      Johannesburg: ['Braamfontein', 'Rosebank', 'Sandton', 'Midrand', 'Randburg', 'Fourways'],
      Pretoria: ['Hatfield', 'Centurion'],
      'Cape Town': ['Rondebosch', 'Claremont', 'Woodstock', 'Observatory', 'Bellville'],
      Durban: ['Umhlanga', 'Westville'],
    };
    for (const [city, list] of Object.entries(suburbs)) {
      for (const s of list) expect(findCity(s.toUpperCase())?.name, s).toBe(city);
    }
    expect(findProvince(' gauteng ')).toBe('Gauteng');
    expect(findProvince('Narnia')).toBeUndefined();
  });
});

describe('haversineKm', () => {
  it('is zero for the same point', () => expect(haversineKm(1, 2, 1, 2)).toBe(0));
  it('matches known distances', () => {
    const jhb = findCity('Johannesburg')!;
    const pta = findCity('Pretoria')!;
    const cpt = findCity('Cape Town')!;
    expect(haversineKm(jhb.lat, jhb.lon, pta.lat, pta.lon)).toBeGreaterThan(50);
    expect(haversineKm(jhb.lat, jhb.lon, pta.lat, pta.lon)).toBeLessThan(60);
    expect(haversineKm(jhb.lat, jhb.lon, cpt.lat, cpt.lon)).toBeGreaterThan(1250);
    expect(haversineKm(jhb.lat, jhb.lon, cpt.lat, cpt.lon)).toBeLessThan(1290);
  });
});

describe('nearMe', () => {
  const events = [
    ev({ id: 'jhb', mode: 'in-person', country: 'ZA', province: 'Gauteng', city: 'Johannesburg' }),
    ev({ id: 'pta', mode: 'hybrid', country: 'ZA', province: 'Gauteng', city: 'Pretoria' }),
    ev({ id: 'cpt', mode: 'in-person', country: 'ZA', province: 'Western Cape', city: 'Cape Town' }),
    ev({ id: 'wc-only', mode: 'in-person', country: 'ZA', province: 'Western Cape' }),
    ev({ id: 'city-only', mode: 'in-person', country: 'ZA', city: 'Stellenbosch' }),
    ev({ id: 'online', mode: 'online', country: 'ZA', city: 'Johannesburg' }),
    ev({ id: 'abroad', mode: 'in-person', country: 'KE', city: 'Nairobi' }),
  ];
  const ids = (r: Event[]) => r.map((e) => e.id).sort();

  it('filters by city and radius', () => {
    expect(ids(nearMe(events, { city: 'Johannesburg', radiusKm: 10 }))).toEqual(['jhb']);
    expect(ids(nearMe(events, { city: 'Johannesburg', radiusKm: 100 }))).toEqual(['jhb', 'pta']);
    // wc-only has no city but is in Cape Town's province, so it is kept
    expect(ids(nearMe(events, { city: 'Cape Town', radiusKm: 100 }))).toEqual(['city-only', 'cpt', 'wc-only']);
  });
  it('keeps unplaceable SA events only when their province matches the chosen city', () => {
    const list = [
      ev({ id: 'gp-null', mode: 'in-person', country: 'ZA', province: 'Gauteng', city: null }),
      ev({ id: 'gp-unknown', mode: 'in-person', country: 'ZA', province: 'Gauteng', city: 'Nowhereville' }),
      ev({ id: 'wc-null', mode: 'in-person', country: 'ZA', province: 'Western Cape' }),
      ev({ id: 'none', mode: 'in-person', country: 'ZA' }),
    ];
    expect(ids(nearMe(list, { city: 'Johannesburg', radiusKm: 10 }))).toEqual(['gp-null', 'gp-unknown']);
  });
  it('filters by province (including via the event city), ignoring radius', () => {
    expect(ids(nearMe(events, { province: 'Western Cape', radiusKm: 1 }))).toEqual(['city-only', 'cpt', 'wc-only']);
  });
  it('returns all in-person SA events with no place, never online or foreign ones', () => {
    expect(ids(nearMe(events, { radiusKm: 50 }))).toEqual(['city-only', 'cpt', 'jhb', 'pta', 'wc-only']);
  });
  it('returns nothing for unknown places', () => {
    expect(nearMe(events, { city: 'Atlantis', radiusKm: 5000 })).toEqual([]);
    expect(nearMe(events, { province: 'Atlantis', radiusKm: 5 })).toEqual([]);
  });
});

describe('onlineSouthAfrica', () => {
  it('keeps online and hybrid events with country ZA', () => {
    const r = onlineSouthAfrica([
      ev({ id: 'a', mode: 'online', country: 'ZA' }),
      ev({ id: 'b', mode: 'online', country: null }),
      ev({ id: 'c', mode: 'hybrid', country: 'ZA' }),
      ev({ id: 'd', mode: 'in-person', country: 'ZA' }),
    ]);
    expect(r.map((e) => e.id)).toEqual(['a', 'c']);
  });
});

describe('onlineWorldwide', () => {
  it('excludes ZA events, includes friendly non-ZA online and hybrid ones', () => {
    const night = { start: '2026-11-10T01:00:00+02:00', end: '2026-11-10T03:00:00+02:00' };
    const r = onlineWorldwide([
      ev({ id: 'za', mode: 'online', country: 'ZA' }),
      ev({ id: 'za-hybrid', mode: 'hybrid', country: 'ZA' }),
      ev({ id: 'world', mode: 'online', country: null }),
      ev({ id: 'us-hybrid', mode: 'hybrid', country: 'US' }),
      ev({ id: 'us-night-hybrid', mode: 'hybrid', country: 'US', ...night }),
      ev({ id: 'us-in-person', mode: 'in-person', country: 'US' }),
    ]);
    expect(r.map((e) => e.id)).toEqual(['world', 'us-hybrid']);
  });
  it('a ZA hybrid shows in Near me and Online in SA but not worldwide', () => {
    const h = ev({ id: 'h', mode: 'hybrid', country: 'ZA' });
    expect(nearMe([h], { radiusKm: 10 })).toHaveLength(1);
    expect(onlineSouthAfrica([h])).toHaveLength(1);
    expect(onlineWorldwide([h])).toHaveLength(0);
  });
});

describe('saFriendly', () => {
  it('11pm in Alaska (UTC-9) is 10am in SA', () => {
    expect(
      saFriendly(ev({ start: '2026-11-10T23:00:00', end: '2026-11-10T23:30:00', timezone: 'America/Anchorage' })),
    ).toBe(true);
    expect(saFriendly(ev({ start: '2026-11-10T23:00:00-09:00', end: '2026-11-10T23:30:00-09:00' }))).toBe(true);
  });
  it('3am SAST is not friendly', () => {
    expect(saFriendly(ev({ start: '2026-11-10T01:00:00Z', end: '2026-11-10T02:00:00Z' }))).toBe(false);
  });
  it('treats times with no timezone as SAST', () => {
    expect(saFriendly(ev({ start: '2026-11-10T09:00:00', end: '2026-11-10T12:00:00' }))).toBe(true);
    expect(saFriendly(ev({ start: '2026-11-10T23:00:00', end: '2026-11-10T23:59:00' }))).toBe(false);
  });
  it('handles the 08:00 and 22:00 SAST edges', () => {
    expect(saFriendly(ev({ start: '2026-11-10T06:00:00Z', end: '2026-11-10T06:30:00Z' }))).toBe(true); // 08:00-08:30
    expect(saFriendly(ev({ start: '2026-11-10T05:00:00Z', end: '2026-11-10T06:00:00Z' }))).toBe(false); // ends at 08:00
    expect(saFriendly(ev({ start: '2026-11-10T19:30:00Z', end: '2026-11-10T20:30:00Z' }))).toBe(true); // 21:30-22:30
    expect(saFriendly(ev({ start: '2026-11-10T20:00:00Z', end: '2026-11-10T21:00:00Z' }))).toBe(false); // starts at 22:00
  });
  it('is true when a live span straddles the window or lasts a day or more', () => {
    expect(saFriendly(ev({ start: '2026-11-10T20:00:00Z', end: '2026-11-11T05:00:00Z' }))).toBe(false); // 22:00-07:00
    expect(saFriendly(ev({ start: '2026-11-10T20:00:00Z', end: '2026-11-11T06:30:00Z' }))).toBe(true); // to 08:30
    expect(saFriendly(ev({ start: '2026-11-10T00:00:00Z', end: '2026-11-12T00:00:00Z' }))).toBe(true);
  });
  it('uses the zone for date-only events: working hours there vs SAST', () => {
    // Auckland 09:00-17:00 = 22:00-06:00 SAST (NZDT, UTC+13 in Nov) -> not friendly
    expect(saFriendly(ev({ start: '2026-11-10', end: '2026-11-10', timezone: 'Pacific/Auckland' }))).toBe(false);
    // Los Angeles 09:00-17:00 PST = 19:00-03:00 SAST -> overlaps until 22:00
    expect(saFriendly(ev({ start: '2026-12-04', end: '2026-12-06', timezone: 'America/Los_Angeles' }))).toBe(true);
    expect(saFriendly(ev({ start: '2026-11-10', end: '2026-11-10', timezone: 'Europe/London' }))).toBe(true);
  });
  it('is true for date-only events without a timezone (async windows)', () => {
    expect(saFriendly(ev({ start: '2026-10-01', end: '2026-11-12' }))).toBe(true);
    expect(saFriendly(ev({ start: '2026-11-10', end: '2026-11-10' }))).toBe(true);
  });
  it('is true for long date-only ranges even in an awkward zone', () => {
    expect(saFriendly(ev({ start: '2026-10-01', end: '2026-11-12', timezone: 'Pacific/Auckland' }))).toBe(true);
  });
});
