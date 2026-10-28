import { findCity, findProvince } from '../../src/lib/places';

export interface Candidate {
  name: string | null;
  /** ISO dates (YYYY-MM-DD) found in the text, in order, no duplicates. */
  dates: string[];
  city: string | null;
  province: string | null;
  /** True when the text mentions South Africa or a known SA place. */
  southAfrica: boolean;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
// shortcut: a missing year is assumed to be 2026 (the site's window), revisit after 2026
const DEFAULT_YEAR = 2026;

const EVENT_WORD = /\b(hackathon|datathon|codeathon|hack day|challenge|competition|olympiad)\b/i;
const NAME_RE = /((?:[A-Z][\w&'.-]*\s+){0,5}(?:Hackathon|Datathon|Codeathon|Hack Day|Challenge|Competition|Olympiad)(?:\s+(?:20\d\d))?)/;

function iso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

const monthIndex = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase());

function findDates(text: string): string[] {
  const found: { at: number; date: string }[] = [];
  // "14 November 2026", "14-16 Nov", "14th of November"
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[-–]\\s*(\\d{1,2})(?:st|nd|rd|th)?)?\\s+(?:of\\s+)?${MONTH_RE}\\b(?:,?\\s+(20\\d\\d))?`, 'gi');
  // "November 14, 2026", "Nov 14-16"
  const monthFirst = new RegExp(`\\b${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[-–]\\s*(\\d{1,2})(?:st|nd|rd|th)?)?\\b(?:,?\\s+(20\\d\\d))?`, 'gi');
  for (const m of text.matchAll(dayFirst)) {
    const y = m[4] ? Number(m[4]) : DEFAULT_YEAR;
    for (const d of [m[1], m[2]]) {
      const v = d && iso(y, monthIndex(m[3]), Number(d));
      if (v) found.push({ at: m.index!, date: v });
    }
  }
  for (const m of text.matchAll(monthFirst)) {
    const y = m[4] ? Number(m[4]) : DEFAULT_YEAR;
    for (const d of [m[2], m[3]]) {
      const v = d && iso(y, monthIndex(m[1]), Number(d));
      if (v) found.push({ at: m.index!, date: v });
    }
  }
  const out: string[] = [];
  for (const f of found.sort((a, b) => a.at - b.at)) if (!out.includes(f.date)) out.push(f.date);
  return out;
}

function findPlaces(text: string) {
  const words = text.match(/[A-Za-z][A-Za-z'-]*/g) ?? [];
  let city: string | null = null;
  let province: string | null = null;
  let southAfrica = /\bsouth africa\b|\brsa\b/i.test(text);
  for (let i = 0; i < words.length; i++) {
    for (const n of [1, 2]) {
      const gram = words.slice(i, i + n).join(' ');
      if (!city) city = findCity(gram)?.name ?? null;
      if (!province) province = findProvince(gram) ?? null;
    }
  }
  if (city || province) southAfrica = true;
  if (city && !province) province = findCity(city)!.province;
  return { city, province, southAfrica };
}

/** Pure: reads one post's text, returns null when it does not look like a hackathon/competition post. */
export function extractCandidate(text: string): Candidate | null {
  if (!EVENT_WORD.test(text)) return null;
  const name = text.match(NAME_RE)?.[1].trim() ?? null;
  return { name, dates: findDates(text), ...findPlaces(text) };
}
