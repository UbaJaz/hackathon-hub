import { isIsoDate, toMs } from './dates';

export interface SubmitForm {
  title: string;
  organiser: string;
  kind: string;
  mode: string;
  country: string;
  province: string;
  city: string;
  start: string;
  end: string;
  url: string;
  prize: string;
  notes: string;
  contact: string;
}

export const EMPTY_FORM: SubmitForm = {
  title: '', organiser: '', kind: 'hackathon', mode: 'in-person', country: 'ZA', province: '', city: '',
  start: '', end: '', url: '', prize: '', notes: '', contact: '',
};

// Set VITE_SUBMIT_EMAIL / VITE_SUBMIT_REPO ("owner/repo") at build time; a link without a target is hidden.
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
export const SUBMIT_EMAIL = env.VITE_SUBMIT_EMAIL ?? '';
export const SUBMIT_REPO = env.VITE_SUBMIT_REPO ?? '';

/** Returns a message per bad field (empty object = ok). Fields match what `validateEvent` needs. */
export function checkForm(f: SubmitForm): Partial<Record<keyof SubmitForm, string>> {
  const errors: Partial<Record<keyof SubmitForm, string>> = {};
  if (!f.title.trim()) errors.title = 'Enter the event name';
  if (!f.organiser.trim()) errors.organiser = 'Enter the organiser';
  if (!/^https?:\/\/\S+$/.test(f.url.trim())) errors.url = 'Enter a link starting with http:// or https://';
  if (!isIsoDate(f.start)) errors.start = 'Pick a start date';
  if (!isIsoDate(f.end)) errors.end = 'Pick an end date';
  else if (!errors.start && toMs(f.end, undefined, true) < toMs(f.start)) errors.end = 'End date is before the start date';
  if (f.country && !/^[A-Za-z]{2}$/.test(f.country.trim())) errors.country = 'Use a 2-letter country code, e.g. ZA';
  return errors;
}

/** The event fields as JSON, in the shape `npm run review` reads from data/review/submissions.json. */
export function submissionJson(f: SubmitForm): string {
  const trim = (s: string) => s.trim();
  const { contact: _contact, ...fields } = f;
  return JSON.stringify(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, trim(v)])), null, 2);
}

function bodyText(f: SubmitForm): string {
  return [
    `Event: ${f.title.trim()}`,
    `Organiser: ${f.organiser.trim()}`,
    `Dates: ${f.start} to ${f.end}`,
    `Where: ${[f.city, f.province, f.country].map((s) => s.trim()).filter(Boolean).join(', ') || 'online'} (${f.mode})`,
    `Link: ${f.url.trim()}`,
    f.contact.trim() ? `Contact: ${f.contact.trim()}` : false,
    '',
    'Details for the review queue:',
    '```json',
    submissionJson(f),
    '```',
  ]
    .filter((l) => l !== false)
    .join('\n');
}

/** Prefilled mailto: and GitHub new-issue links; an empty string means that target is not configured. */
export function submitLinks(f: SubmitForm, email = SUBMIT_EMAIL, repo = SUBMIT_REPO) {
  const title = `Hackathon submission: ${f.title.trim()}`;
  const q = (o: Record<string, string>) => new URLSearchParams(o).toString().replace(/\+/g, '%20');
  return {
    mailto: email ? `mailto:${email}?${q({ subject: title, body: bodyText(f) })}` : '',
    issue: repo ? `https://github.com/${repo}/issues/new?${q({ title, body: bodyText(f), labels: 'submission' })}` : '',
  };
}
