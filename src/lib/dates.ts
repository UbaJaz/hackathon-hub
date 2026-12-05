export const SA_TZ = 'Africa/Johannesburg';
const DAY = 24 * 3600_000;

// Fixed list: Node and Chrome disagree on en-GB short September ('Sept').
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '14 Sep 2026' from a YYYY-MM-DD date. */
export const shortDate = (d: string, year = true): string => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}${year ? ` ${d.slice(0, 4)}` : ''}`;

/** ISO 8601 date or datetime (optional offset). Nothing else is accepted. */
const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
// Round-trip the date part: Date.parse accepts 2026-02-30 and rolls it into March.
export const isIsoDate = (v: string): boolean =>
  ISO.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(Date.parse(`${v.slice(0, 10)}T00:00:00Z`)).toISOString().slice(0, 10) === v.slice(0, 10);

/** Today's date (YYYY-MM-DD) in South Africa. */
export function todayInSA(now: Date = new Date()): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: SA_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}

/** Offset (ms) of a zone from UTC at a given instant. */
function zoneOffsetMs(utcMs: number, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(utcMs))
      .map((x) => [x.type, Number(x.value)]),
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(utcMs / 1000) * 1000;
}

/** UTC ms of a wall-clock time ("YYYY-MM-DD", "HH:MM[:SS]") in an IANA zone. */
export function wallToUtc(date: string, time: string, tz: string): number {
  const guess = Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`);
  const first = guess - zoneOffsetMs(guess, tz);
  return guess - zoneOffsetMs(first, tz);
}

export const addDays = (date: string, n: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/**
 * Parses an event start/end to UTC ms. Offset-less times are wall time in `tz`.
 * A date-only end means the last millisecond of that day in `tz`.
 */
export function toMs(value: string, tz: string = SA_TZ, isEnd = false): number {
  if (!value.includes('T')) return wallToUtc(isEnd ? addDays(value, 1) : value, '00:00', tz) - (isEnd ? 1 : 0);
  if (/(Z|[+-]\d\d:?\d\d)$/i.test(value)) return Date.parse(value.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  const [d, t] = value.split('T');
  return wallToUtc(d, t, tz);
}
