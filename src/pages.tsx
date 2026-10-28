import { useState } from 'react';
import { EMPTY_FORM, checkForm, submitLinks, type SubmitForm } from './lib/submit';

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
      <h2>Organisers: list your event</h2>
      <p>
        Running a hackathon or competition? It is free to be listed. Use the <a href="#/submit">Submit a hackathon</a>{' '}
        form and we will check it and add it.
      </p>
    </main>
  );
}

const FIELDS: { key: keyof SubmitForm; label: string; type?: string; options?: string[]; required?: boolean }[] = [
  { key: 'title', label: 'Event name', required: true },
  { key: 'organiser', label: 'Organiser', required: true },
  { key: 'kind', label: 'Kind', options: ['hackathon', 'competition'] },
  { key: 'mode', label: 'Mode', options: ['in-person', 'online', 'hybrid'] },
  { key: 'country', label: 'Country code (ZA, or blank if open worldwide)' },
  { key: 'province', label: 'Province' },
  { key: 'city', label: 'City' },
  { key: 'start', label: 'Start date', type: 'date', required: true },
  { key: 'end', label: 'End date', type: 'date', required: true },
  { key: 'url', label: 'Link to the event page', type: 'url', required: true },
  { key: 'prize', label: 'Prize (optional)' },
  { key: 'contact', label: 'Your email (optional)', type: 'email' },
];

export function Submit() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [shown, setShown] = useState(false);
  const errors = checkForm(form);
  const links = shown ? submitLinks(form) : null;
  const bad = Object.keys(errors).length > 0;

  return (
    <main>
      <h1>Submit a hackathon</h1>
      <p className="meta">Fill in the details, then send them by email or as a GitHub issue. Nothing is stored on this site.</p>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          setShown(true);
        }}
      >
        {FIELDS.map((f) => (
          <label key={f.key}>
            {f.label}
            {f.options ? (
              <select value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                {f.options.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input
                type={f.type ?? 'text'}
                value={form[f.key]}
                required={f.required}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            )}
            {shown && errors[f.key] && <span role="alert">{errors[f.key]}</span>}
          </label>
        ))}
        <label>
          Anything else (optional)
          <textarea value={form.notes} rows={3} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </label>
        <button type="submit" className="primary">
          Prepare submission
        </button>
      </form>
      <p role="status">
        {links && bad && 'Please fix the problems above.'}
        {links && !bad && !links.mailto && !links.issue && 'Submissions are not configured on this site yet.'}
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
        </p>
      )}
    </main>
  );
}
