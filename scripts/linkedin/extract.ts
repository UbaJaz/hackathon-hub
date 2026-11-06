import { todayInSA } from '../../src/lib/dates';
import { findCity, findProvince } from '../../src/lib/places';

export interface Candidate {
  name: string | null;
  /** ISO dates (YYYY-MM-DD) of the last date range in the text (start, then end), no duplicates. */
  dates: string[];
  city: string | null;
  province: string | null;
  /** True when the text mentions South Africa or a known SA place. */
  southAfrica: boolean;
  /** The last date written after a deadline word ("applications close 30 September"), if any. */
  registration_closes?: string;
  /** Set (true) when the post looks like a result ("we won", "congratulations") or its dates are over. */
  past?: true;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const EVENT_WORD = /\b(hackathon|datathon|codeathon|hack day|challenge|competition|olympiad)\b/i;
const NAME_RE = /((?:[A-Z][\w&'.-]*\s+){0,5}(?:Hackathon|Datathon|Codeathon|Hack Day|Challenge|Competition|Olympiad)(?:\s+(?:20\d\d))?)/;
// A date right after one of these is a deadline, not the event.
const DEADLINE = /\b(?:close[sd]?|deadline|apply by|register by)\b[^.!?\n]*$/i;
const PAST = /\bwe won\b|\bcongratulations\b/i;
// Everyday words that are also place aliases: only a place when followed by ", <SA city/province/South Africa>".
const AMBIGUOUS = new Set(['observatory', 'claremont', 'woodstock', 'george']);

function iso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

const monthIndex = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase());
// "may" the verb is not a month: only "May"/"MAY" counts.
const monthOk = (s: string) => !/^may$/i.test(s) || /^[A-Z]/.test(s);

/** Year for a date written without one: the earliest of year-1, year, year+1 that is at most 60 days before `today`. */
function inferYear(m: number, d: number, today: string): number {
  const cutoff = new Date(Date.parse(today) - 60 * 864e5).toISOString().slice(0, 10);
  const y = Number(today.slice(0, 4));
  return [y - 1, y, y + 1].find((c) => (iso(c, m, d) ?? '') >= cutoff) ?? y;
}

/** The last date range in the text (a list of 1-2 ISO dates), ignoring dates that follow deadline words. */
function findDates(text: string, today: string): { dates: string[]; closes?: string } {
  const found: { at: number; dates: string[] }[] = [];
  const deadlines: { at: number; dates: string[] }[] = [];
  const add = (at: number, ...ds: (string | null)[]) => {
    const dates = ds.filter((d): d is string => !!d);
    if (!dates.length) return;
    (DEADLINE.test(text.slice(Math.max(0, at - 30), at)) ? deadlines : found).push({ at, dates });
  };
  // "14 November 2026", "14-16 Nov", "14th of November"
  // "30 Dec - 2 Jan" (month before the dash) is a range too
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:(?:\\s+${MONTH_RE})?\\s*[-–]\\s*(\\d{1,2})(?:st|nd|rd|th)?)?\\s+(?:of\\s+)?${MONTH_RE}\\b(?:,?\\s+(20\\d\\d))?`, 'gi');
  // "November 14, 2026", "Nov 14-16"
  const monthFirst = new RegExp(`\\b${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[-–]\\s*(\\d{1,2})(?:st|nd|rd|th)?)?\\b(?:,?\\s+(20\\d\\d))?`, 'gi');
  for (const m of text.matchAll(dayFirst)) {
    if (!monthOk(m[4]) || (m[2] && !monthOk(m[2]))) continue;
    const [m1, m2] = [m[2] ?? m[4], m[4]].map(monthIndex);
    const wraps = m2 < m1; // '30 Dec - 2 Jan': the end is in the next year
    const y1 = m[5] ? Number(m[5]) - (wraps ? 1 : 0) : inferYear(m1, Number(m[1]), today);
    add(m.index!, iso(y1, m1, Number(m[1])), m[3] ? iso(y1 + (wraps ? 1 : 0), m2, Number(m[3])) : null);
  }
  for (const m of text.matchAll(monthFirst)) {
    if (!monthOk(m[1])) continue;
    const y = m[4] ? Number(m[4]) : inferYear(monthIndex(m[1]), Number(m[2]), today);
    add(m.index!, ...[m[2], m[3]].map((d) => (d ? iso(y, monthIndex(m[1]), Number(d)) : null)));
  }
  // "2026-11-14", "2026/11/14"
  for (const m of text.matchAll(/\b(20\d\d)[-/](\d{1,2})[-/](\d{1,2})\b/g)) add(m.index!, iso(+m[1], +m[2] - 1, +m[3]));
  // "14/11/2026" (day first)
  for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/g)) add(m.index!, iso(+m[3], +m[2] - 1, +m[1]));
  const last = found.sort((a, b) => a.at - b.at).pop();
  const closes = deadlines.sort((a, b) => a.at - b.at).pop()?.dates.at(-1);
  return { dates: last ? [...new Set(last.dates)] : [], ...(closes ? { closes } : {}) };
}

/** Province from a full name, or a code ('GP') only as ", GP" right after a known SA city ('Durban, KZN'). */
function findProvinceIn(text: string, words: { w: string; at: number }[]): string | null {
  for (let i = 0; i < words.length; i++) {
    for (const n of [1, 2]) {
      const gram = words.slice(i, i + n).map((x) => x.w).join(' ');
      // province codes ('mp', 'ec', 'gp') are plain words; they are handled below
      const p = gram.length <= 3 ? undefined : findProvince(gram);
      if (p) return p;
    }
  }
  for (const m of text.matchAll(/([A-Za-z][A-Za-z'-]*(?:\s[A-Za-z][A-Za-z'-]*)?)\s*,\s*([A-Z]{2}|KZN)\b/g)) {
    const before = m[1].split(/\s/);
    if (before.some((_, k) => findCity(before.slice(k).join(' ')))) {
      const p = findProvince(m[2]);
      if (p) return p;
    }
  }
  return null;
}

function findPlaces(text: string) {
  const words = [...text.matchAll(/[A-Za-z][A-Za-z'-]*/g)].map((m) => ({ w: m[0], at: m.index! }));
  let city: string | null = null;
  for (let i = 0; i < words.length && !city; i++) {
    for (const n of [1, 2]) {
      const gram = words.slice(i, i + n).map((x) => x.w).join(' ');
      const found = findCity(gram);
      if (!found) continue;
      if (AMBIGUOUS.has(gram.toLowerCase())) {
        const end = words[i + n - 1].at + words[i + n - 1].w.length;
        const next = /^\s*,\s*([A-Za-z-]+(?:\s+[A-Za-z-]+)?)/.exec(text.slice(end))?.[1] ?? '';
        const [a, b] = [next.split(/\s+/)[0], next];
        if (!(findCity(a) || findProvince(a) || findCity(b) || findProvince(b) || /^south africa/i.test(next))) continue;
      }
      city = found.name;
      break;
    }
  }
  const province = findProvinceIn(text, words) ?? (city ? findCity(city)!.province : null);
  const saWord = /\bsouth africa\b/i.test(text) || /\bRSA\b(?!\s+(?:encryption|key))/.test(text);
  return { city, province, southAfrica: saWord || !!(city || province) };
}

/** Pure: reads one post's text, returns null when it does not look like a hackathon/competition post. */
export function extractCandidate(text: string, today: string = todayInSA()): Candidate | null {
  if (!EVENT_WORD.test(text)) return null;
  const name = text.match(NAME_RE)?.[1].trim() ?? null;
  const { dates, closes } = findDates(text, today);
  const past = PAST.test(text) || (dates.length > 0 && dates[dates.length - 1] < today);
  return { name, dates, ...(closes ? { registration_closes: closes } : {}), ...findPlaces(text), ...(past ? { past: true as const } : {}) };
}
