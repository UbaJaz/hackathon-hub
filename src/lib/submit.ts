import { isIsoDate, toMs } from './dates';
import { AUDIENCES, WEEKDAYS } from './events';

export interface SubmitForm {
  title: string;
  organiser: string;
  kind: string;
  audience: string; // one of university | high-school | professional
  price: string;
  repeat_day: string; // '' = does not repeat, else mon..sun
  repeat_time: string;
  mode: string;
  country: string;
  province: string;
  city: string;
  start: string;
  end: string;
  registration_closes: string;
  url: string;
  prize: string;
  notes: string;
  contact: string;
}

export const EMPTY_FORM: SubmitForm = {
  title: '', organiser: '', kind: 'hackathon', audience: 'university', price: '', repeat_day: '', repeat_time: '', mode: 'in-person', country: 'ZA', province: '', city: '',
  start: '', end: '', registration_closes: '', url: '', prize: '', notes: '', contact: '',
};

export const NOTES_MAX = 500;
const REPO_RE = /^[\w.-]+\/[\w.-]+$/;
const EMAIL_RE = /^[^\s?&#,;<>"]+@[^\s?&#,;<>"]+$/;
// Mail clients and browsers choke on very long links, so past these sizes the page offers "Copy details" instead.
export const MAILTO_MAX = 1900;
export const ISSUE_MAX = 7500;

// Set VITE_SUBMIT_EMAIL / VITE_SUBMIT_REPO ("owner/repo") at build time; a target that is unset or malformed is ignored.
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
export const SUBMIT_EMAIL = EMAIL_RE.test(env.VITE_SUBMIT_EMAIL ?? '') ? env.VITE_SUBMIT_EMAIL! : '';
export const SUBMIT_REPO = REPO_RE.test(env.VITE_SUBMIT_REPO ?? '') ? env.VITE_SUBMIT_REPO! : '';

/** Returns a message per bad field (empty object = ok). Fields match what `validateEvent` needs. */
export function checkForm(f: SubmitForm): Partial<Record<keyof SubmitForm, string>> {
  const errors: Partial<Record<keyof SubmitForm, string>> = {};
  if (!f.title.trim()) errors.title = 'Enter the event name';
  if (!f.organiser.trim()) errors.organiser = 'Enter the organiser';
  const url = f.url.trim();
  if (!/^https?:\/\/\S+$/.test(url) || !URL.canParse(url)) errors.url = 'Enter a link starting with http:// or https://';
  if (!isIsoDate(f.start)) errors.start = 'Pick a start date';
  if (!isIsoDate(f.end)) errors.end = 'Pick an end date';
  else if (!errors.start && toMs(f.end, undefined, true) < toMs(f.start)) errors.end = 'End date is before the start date';
  const rc = f.registration_closes.trim();
  if (rc && !isIsoDate(rc)) errors.registration_closes = 'Pick a valid date';
  else if (rc && !errors.end && rc > f.end) errors.registration_closes = 'Registration cannot close after the event ends';
  if (f.price.trim().length > 30) errors.price = 'Keep the price under 30 characters, e.g. Free or R50';
  if (f.repeat_day && !(WEEKDAYS as readonly string[]).includes(f.repeat_day)) errors.repeat_day = 'Pick a weekday';
  if (f.repeat_time.trim() && !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.repeat_time.trim())) errors.repeat_time = 'Use a time like 18:00';
  if (f.audience && !(AUDIENCES as readonly string[]).includes(f.audience)) errors.audience = 'Pick an audience';
  if (f.country &&!/^[A-Za-z]{2}$/.test(f.country.trim())) errors.country = 'Use a 2-letter country code, e.g. ZA';
  if (f.notes.length > NOTES_MAX) errors.notes = `Keep this under ${NOTES_MAX} characters`;
  return errors;
}

/** The event fields as compact JSON, in the shape `npm run review` reads from data/review/submissions.json. */
export function submissionJson(f: SubmitForm): string {
  const { contact: _contact, audience, repeat_day, repeat_time, ...fields } = f;
  const out: Record<string, unknown> = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.trim()]));
  out.country = out.country ? String(out.country).toUpperCase() : null; // blank = open worldwide
  out.registration_closes = out.registration_closes || null;
  out.price = out.price || null;
  out.audience = audience ? [audience] : null;
  out.repeats = repeat_day ? { every: 'week', day: repeat_day, ...(repeat_time.trim() && { time: repeat_time.trim() }) } : null;
  return JSON.stringify(out);
}

/** The text sent to the organiser. The contact email goes in only when `withContact` (mail), never in a public issue. */
export function bodyText(f: SubmitForm, withContact: boolean): string {
  const json = submissionJson(f);
  // A fence longer than any backtick run in the text cannot be closed early by the notes.
  const fence = '`'.repeat(Math.max(3, ...(json.match(/`+/g) ?? []).map((r) => r.length + 1)));
  return [
    `Event: ${f.title.trim()}`,
    `Organiser: ${f.organiser.trim()}`,
    `Dates: ${f.start} to ${f.end}`,
    `Where: ${[f.city, f.province, f.country.toUpperCase()].map((s) => s.trim()).filter(Boolean).join(', ') || 'online'} (${f.mode})`,
    `Link: ${f.url.trim()}`,
    withContact && f.contact.trim() ? `Contact: ${f.contact.trim()}` : false,
    '',
    'Details for the review queue:',
    `${fence}json`,
    json,
    fence,
  ]
    .filter((l) => l !== false)
    .join('\n');
}

/**
 * Prefilled mailto: and GitHub new-issue links. An empty string means that target is not configured,
 * malformed, or the link would be too long (the page then offers `bodyText` to copy).
 */
export function submitLinks(f: SubmitForm, email = SUBMIT_EMAIL, repo = SUBMIT_REPO) {
  const title = `Hackathon submission: ${f.title.trim()}`;
  const q = (o: Record<string, string>) => new URLSearchParams(o).toString().replace(/\+/g, '%20');
  const mailto = EMAIL_RE.test(email) ? `mailto:${email}?${q({ subject: title, body: bodyText(f, true) })}` : '';
  const issue = REPO_RE.test(repo)
    ? `https://github.com/${repo}/issues/new?${q({ title, body: bodyText(f, false), labels: 'submission' })}`
    : '';
  return { mailto: mailto.length > MAILTO_MAX ? '' : mailto, issue: issue.length > ISSUE_MAX ? '' : issue };
}
