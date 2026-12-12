import { useState } from 'react';
import { KINDS, WEEKDAYS } from './lib/events';
import { TAGLINE } from './lib/site';
import { goatcounterUrl } from './lib/track';
import { EMPTY_FORM, NOTES_MAX, SUBMIT_EMAIL, SUBMIT_REPO, bodyText, checkForm, submitLinks, type SubmitForm } from './lib/submit';

export function About() {
  return (
    <main>
      <h1>About Hackathon Hub</h1>
      <p>
        South African students often hear about hackathons and competitions too late: after registration closed, or
        never. Hackathon Hub puts the events open to South Africans in one place, South African events first, with
        online events at hours that work in SAST.
      </p>
      <p>
        Events marked <strong>unverified</strong> were found automatically or have not been checked with the organiser,
        and <strong>dates estimated</strong> means the dates may change. Always confirm on the organiser's page.
      </p>
      <p>{TAGLINE}: hackathons, competitions, meetups, talks, workshops and open days, with high school and professional events tagged.</p>
      <h2>Organisers: list your event</h2>
      <p>
        Running a tech or science event in Cape Town, or a hackathon or competition? It is free to be listed. Use the <a href="#/submit">Submit an event</a>{' '}
        form and we will check it and add it.
      </p>
      {goatcounterUrl() && (
        <p className="meta">We count page views and link clicks without cookies or personal information (GoatCounter).</p>
      )}
    </main>
  );
}

const FIELDS: { key: keyof SubmitForm; label: string; type?: string; options?: string[]; required?: boolean }[] = [
  { key: 'title', label: 'Event name', required: true },
  { key: 'organiser', label: 'Organiser', required: true },
  { key: 'kind', label: 'Kind', options: [...KINDS] },
  { key: 'audience', label: 'Audience', options: ['university', 'high-school', 'professional'] },
  { key: 'price', label: 'Price (Free, R50, R100-R250; optional)' },
  { key: 'repeat_day', label: 'Repeats every week on (optional)', options: ['', ...WEEKDAYS] },
  { key: 'repeat_time', label: 'Repeat time, SAST (optional)', type: 'time' },
  { key: 'mode', label: 'Mode', options: ['in-person', 'online', 'hybrid'] },
  { key: 'country', label: 'Country code (ZA, or blank if open worldwide)' },
  { key: 'province', label: 'Province' },
  { key: 'city', label: 'City' },
  { key: 'start', label: 'Start date', type: 'date', required: true },
  { key: 'end', label: 'End date', type: 'date', required: true },
  { key: 'registration_closes', label: 'Registration closes (optional)', type: 'date' },
  { key: 'url', label: 'Link to the event page', type: 'url', required: true },
  { key: 'prize', label: 'Prize (optional)' },
  { key: 'contact', label: 'Your email (optional)', type: 'email' },
];

export function Submit({ email = SUBMIT_EMAIL, repo = SUBMIT_REPO }: { email?: string; repo?: string } = {}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const errors = checkForm(form);
  const links = shown ? submitLinks(form, email, repo) : null;
  const bad = Object.keys(errors).length > 0;
  const badKeys = [...FIELDS.map((f) => f.key), 'notes' as const].filter((k) => errors[k]);
  const tooLong = !!links && !bad && ((!!email && !links.mailto) || (!!repo && !links.issue));

  if (!email && !repo) {
    return (
      <main>
        <h1>Submit an event</h1>
        <p>Submissions are not open yet. Please check back soon.</p>
      </main>
    );
  }

  const field = (key: keyof SubmitForm) => ({
    id: `f-${key}`,
    'aria-invalid': shown && errors[key] ? (true as const) : undefined,
    'aria-describedby': shown && errors[key] ? `f-${key}-err` : undefined,
  });
  const err = (key: keyof SubmitForm) =>
    shown && errors[key] && (
      <span id={`f-${key}-err`} className="field-error">
        {errors[key]}
      </span>
    );

  return (
    <main>
      <h1>Submit an event</h1>
      <p className="meta">Fill in the details, then send them {email && repo ? 'by email or as a GitHub issue' : email ? 'by email' : 'as a GitHub issue'}. Nothing is stored on this site.</p>
      {email && repo && (
        <p className="meta">
          Your email, if you add it, is only put in the email. It is never put in the public GitHub issue.
        </p>
      )}
      {shown && bad && (
        <div role="alert">
          <p>Please fix {badKeys.length === 1 ? 'this problem' : `these ${badKeys.length} problems`}:</p>
          <ul>
            {badKeys.map((k) => (
              <li key={k}>
                <a
                  href={`#f-${k}`}
                  onClick={(e) => {
                    e.preventDefault(); // a #fragment link would change the hash route
                    document.getElementById(`f-${k}`)?.focus();
                  }}
                >
                  {errors[k]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form
        className="filters"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setShown(true);
          setCopied(false);
          const first = badKeys[0];
          if (first) document.getElementById(`f-${first}`)?.focus();
        }}
      >
        {FIELDS.map((f) => (
          <label key={f.key}>
            {f.label}
            {f.options ? (
              <select {...field(f.key)} value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                {f.options.map((o) => (
                  <option key={o} value={o}>{o || 'does not repeat'}</option>
                ))}
              </select>
            ) : (
              <input
                {...field(f.key)}
                type={f.type ?? 'text'}
                value={form[f.key]}
                required={f.required}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            )}
            {err(f.key)}
          </label>
        ))}
        <label>
          Anything else (optional)
          <textarea
            {...field('notes')}
            value={form.notes}
            rows={3}
            maxLength={NOTES_MAX}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          {err('notes')}
        </label>
        <button type="submit" className="primary">
          Prepare submission
        </button>
      </form>
      <p role="status">
        {links && bad && 'Please fix the problems above.'}
        {links && !bad && tooLong && 'These details are too long for a link: copy them instead.'}
        {links && !bad && !tooLong && 'Links ready'}
        {copied && ' Details copied.'}
      </p>
      {links && !bad && (
        <p>
          {links.mailto && <a href={links.mailto}>Send by email</a>}
          {links.mailto && links.issue && ' or '}
          {links.issue && (
            <a href={links.issue} target="_blank" rel="noopener noreferrer">
              Open a GitHub issue
            </a>
          )}
          {tooLong && (
            <>
              {' '}
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(bodyText(form, false)).then(() => setCopied(true), () => {})}
              >
                Copy details
              </button>
            </>
          )}
        </p>
      )}
    </main>
  );
}
