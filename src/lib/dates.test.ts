import { describe, expect, it } from 'vitest';
// @ts-ignore no @types/node in this project; vitest runs under node
import { readFileSync } from 'node:fs';
import { addDays, isIsoDate, toMs, todayInSA, wallToUtc } from './dates';
import { CITIES, findCity, findProvince } from './places';

describe('dates', () => {
  it('todayInSA rolls over at 22:00 UTC', () => {
    expect(todayInSA(new Date('2026-11-05T21:59:00Z'))).toBe('2026-11-05');
    expect(todayInSA(new Date('2026-11-05T22:00:00Z'))).toBe('2026-11-06');
  });
  it('wallToUtc and addDays', () => {
    expect(wallToUtc('2026-11-05', '09:00', 'America/New_York')).toBe(Date.parse('2026-11-05T14:00:00Z'));
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('toMs: offsets win, offset-less is wall time, date-only end is end of day', () => {
    expect(toMs('2026-11-05T09:00:00+02:00')).toBe(Date.parse('2026-11-05T07:00:00Z'));
    expect(toMs('2026-11-05T09:00:00-0500')).toBe(Date.parse('2026-11-05T14:00:00Z'));
    expect(toMs('2026-11-05T09:00:00')).toBe(Date.parse('2026-11-05T07:00:00Z'));
    expect(toMs('2026-11-05T09:00:00', 'America/New_York')).toBe(Date.parse('2026-11-05T14:00:00Z'));
    expect(toMs('2026-11-05')).toBe(Date.parse('2026-11-04T22:00:00Z'));
    expect(toMs('2026-11-05', undefined, true)).toBe(Date.parse('2026-11-05T22:00:00Z') - 1);
  });
  it('isIsoDate accepts ISO 8601 only', () => {
    for (const ok of ['2026-11-10', '2026-11-10T09:00', '2026-11-10T09:00:00Z', '2026-11-10T09:00:00.5+02:00'])
      expect(isIsoDate(ok)).toBe(true);
    for (const bad of ['November 10, 2026', '2026/11/10', '2026-13-01', '10-11-2026', ''])
      expect(isIsoDate(bad)).toBe(false);
  });
});

describe('places', () => {
  it('every city is inside South Africa', () => {
    for (const c of CITIES) {
      expect(c.lat, c.name).toBeGreaterThanOrEqual(-35);
      expect(c.lat, c.name).toBeLessThanOrEqual(-22);
      expect(c.lon, c.name).toBeGreaterThanOrEqual(16);
      expect(c.lon, c.name).toBeLessThanOrEqual(33);
    }
  });
  it('knows the joburg alias', () => {
    expect(findCity('Joburg')?.name).toBe('Johannesburg');
  });
  it('knows province abbreviations', () => {
    const want = {
      kzn: 'KwaZulu-Natal',
      gp: 'Gauteng',
      wc: 'Western Cape',
      ec: 'Eastern Cape',
      nc: 'Northern Cape',
      nw: 'North West',
      fs: 'Free State',
      lp: 'Limpopo',
      mp: 'Mpumalanga',
    };
    for (const [k, v] of Object.entries(want)) expect(findProvince(k.toUpperCase())).toBe(v);
  });
});

describe('form control contrast', () => {
  const css: string = readFileSync('src/App.css', 'utf8');
  const colour = (name: string) => {
    const h = css.match(new RegExp(`--${name}:\\s*#([0-9a-f]{3,6})\\b`, 'i'))![1];
    return '#' + (h.length === 3 ? [...h].map((c) => c + c).join('') : h);
  };
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  it('control border is at least 3:1 on white and on the page background', () => {
    expect(ratio(colour('control-border'), colour('card'))).toBeGreaterThanOrEqual(3);
    expect(ratio(colour('control-border'), colour('bg'))).toBeGreaterThanOrEqual(3);
  });
});
