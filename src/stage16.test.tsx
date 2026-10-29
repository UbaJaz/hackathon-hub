// @vitest-environment jsdom
// Tests for the stage 16 review fixes: url validation, submit privacy and links, footer, accessibility, data safety.
// @ts-ignore no @types/node in this project
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
// @ts-ignore no @types/node in this project
import { tmpdir } from 'node:os';
// @ts-ignore no @types/node in this project
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { saveEvents } from '../scripts/lib/files';
import { creditedSources, validateEvent, type Event } from './lib/events';
import { EMPTY_FORM, bodyText, submissionJson, submitLinks, type SubmitForm } from './lib/submit';
import { Submit } from './pages';
import Root from './Root';

afterEach(cleanup);

const base = {
  id: 'x', title: 'T', organiser: 'O', kind: 'hackathon', mode: 'online', country: null,
  start: '2026-11-01', end: '2026-11-02', url: 'https://ok.example/a', tags: [], source: 's', verified: true, dates_estimated: false,
};
const good: SubmitForm = { ...EMPTY_FORM, title: 'Cape Hack', organiser: 'UCT', start: '2026-11-14', end: '2026-11-15', url: 'https://uct.ac.za/hack', city: 'Cape Town' };

describe('(c) validateEvent url', () => {
  it('needs a parseable http(s) url with a host', () => {
    expect(validateEvent(base).url).toBe('https://ok.example/a');
    for (const url of ['https:// bad url', 'http://x" onmouseover=1', 'javascript:alert(1)', 'ftp://x.example/a', 'https://', 'not a url'])
      expect(() => validateEvent({ ...base, url }), url).toThrow(/bad url/);
  });
});

describe('(e) submit privacy and links', () => {
  it('puts the contact email only in the mailto body, never in the issue', () => {
    const f = { ...good, contact: 'me@private.example' };
    const l = submitLinks(f, 'team@example.com', 'me/hub');
    expect(decodeURIComponent(l.mailto)).toContain('Contact: me@private.example');
    expect(decodeURIComponent(l.issue)).not.toContain('me@private.example');
    expect(bodyText(f, false)).not.toContain('private.example');
  });

  it('uppercases the country and keeps a blank one as null; JSON is compact', () => {
    expect(JSON.parse(submissionJson({ ...good, country: 'za' })).country).toBe('ZA');
    const json = submissionJson({ ...good, country: '' });
    expect(JSON.parse(json).country).toBeNull();
    expect(json).not.toContain('\n');
  });

  it('drops a link that would be too long (mailto 1900, issue 7500)', () => {
    const wide = { ...good, notes: 'é'.repeat(500) }; // each é is 6 characters once encoded twice over in a link
    const l = submitLinks(wide, 'team@example.com', 'me/hub');
    expect(l.mailto).toBe('');
    expect(l.issue).not.toBe('');
    expect(l.issue.length).toBeLessThanOrEqual(7500);
    expect(submitLinks({ ...good, title: 'é'.repeat(1500) }, 'team@example.com', 'me/hub')).toEqual({ mailto: '', issue: '' });
  });

  it('uses a fence longer than any backtick run in the notes', () => {
    const body = bodyText({ ...good, notes: 'a ``` b\n````c' }, false);
    const lines = body.split('\n');
    const open = lines.find((l) => /^`+json$/.test(l))!;
    const fence = open.slice(0, -4);
    expect(fence.length).toBeGreaterThan(4);
    expect(lines[lines.length - 1]).toBe(fence);
  });

  it('ignores a malformed repo or email', () => {
    expect(submitLinks(good, '', 'bad repo').issue).toBe('');
    expect(submitLinks(good, '', 'a/b/c').issue).toBe('');
    expect(submitLinks(good, '', 'a/b').issue).toContain('https://github.com/a/b/issues/new');
    expect(submitLinks(good, 'x@y.z?cc=evil@z.z', '').mailto).toBe('');
  });
});

const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('(e)/(g) submit page', () => {
  it('says submissions are not open when no target is configured, and shows no form', () => {
    render(<Submit email="" repo="" />);
    expect(screen.getByText(/Submissions are not open yet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Prepare submission' })).toBeNull();
  });

  it('shows one summary alert, marks bad fields and focuses the first one', () => {
    render(<Submit email="team@example.com" repo="me/hub" />);
    fireEvent.submit(screen.getByRole('button', { name: 'Prepare submission' }).closest('form')!);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    const title = screen.getByLabelText(/^Event name/);
    expect(title.getAttribute('aria-invalid')).toBe('true');
    const err = document.getElementById(title.getAttribute('aria-describedby')!);
    expect(err?.textContent).toBe('Enter the event name');
    expect(document.activeElement).toBe(title);
    expect(screen.getByLabelText(/^Country code/).getAttribute('aria-invalid')).toBeNull();
  });

  it("announces 'Links ready' and limits the notes box to 500 characters", () => {
    render(<Submit email="team@example.com" repo="me/hub" />);
    fill(/^Event name/, 'Cape Hack');
    fill(/^Organiser/, 'UCT');
    fill(/^Start date/, '2026-11-14');
    fill(/^End date/, '2026-11-15');
    fill(/^Link to the event page/, 'https://uct.ac.za/hack');
    expect(screen.getByLabelText(/^Anything else/).getAttribute('maxlength')).toBe('500');
    fireEvent.submit(screen.getByRole('button', { name: 'Prepare submission' }).closest('form')!);
    expect(screen.getByRole('status').textContent).toContain('Links ready');
    expect(screen.getByRole('link', { name: 'Send by email' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy details' })).toBeNull();
  });

  it('offers Copy details when the mailto link is too long', () => {
    render(<Submit email="team@example.com" repo="me/hub" />);
    fill(/^Event name/, 'Cape Hack');
    fill(/^Organiser/, 'UCT');
    fill(/^Start date/, '2026-11-14');
    fill(/^End date/, '2026-11-15');
    fill(/^Link to the event page/, 'https://uct.ac.za/hack');
    fill(/^Anything else/, 'é'.repeat(500));
    fireEvent.submit(screen.getByRole('button', { name: 'Prepare submission' }).closest('form')!);
    expect(screen.getByRole('button', { name: 'Copy details' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Send by email' })).toBeNull();
  });
});

describe('(f) footer', () => {
  it('credits only the sources present in the data, plus organiser submissions', () => {
    const names = creditedSources({
      events: [{ source: 'devpost.com' }, { source: 'devpost.com' }, { source: 'eventbrite.com search listing' }, { source: 'waicy.org' }, { source: 'submission' }],
    });
    expect(names).toEqual(['Devpost', 'Eventbrite', 'organiser and university pages']);
    expect(creditedSources({ events: [{ source: 'zindi' }] })).toEqual(['Zindi']);
  });

  it('the page footer lists the computed sources and organiser submissions', () => {
    window.location.hash = '';
    render(<Root />);
    const text = screen.getByRole('contentinfo').textContent!;
    expect(text).toContain('and organiser submissions');
    const credited = creditedSources();
    for (const n of ['Devpost', 'MLH', 'Zindi', 'Luma', 'dev.events', 'Eventbrite']) expect(text.includes(n), n).toBe(credited.includes(n));
  });

  it('saveEvents moves `updated` only when the events change', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hh-upd-'));
    try {
      const file = join(dir, 'events.json');
      const doc = { _note: 'n', updated: '2020-01-01', events: [] as Event[] };
      writeFileSync(file, '{\n  "_note": "n",\n  "updated": "2020-01-01",\n  "events": [\n\n  ]\n}\n');
      expect(saveEvents(file, doc, [base as Event], '2026-10-27')).toBe(true);
      expect(JSON.parse(readFileSync(file, 'utf8')).updated).toBe('2026-10-27');
      expect(saveEvents(file, JSON.parse(readFileSync(file, 'utf8')), [base as Event], '2026-11-30')).toBe(false);
      expect(JSON.parse(readFileSync(file, 'utf8')).updated).toBe('2026-10-27');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('(g) route focus', () => {
  it('moves focus to the new page h1 on a route change', () => {
    window.location.hash = '';
    render(<Root />);
    act(() => {
      window.location.hash = '#/about';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    const h1 = screen.getByRole('heading', { name: 'About Hackathon Hub' });
    expect(document.activeElement).toBe(h1);
    expect(h1.getAttribute('tabindex')).toBe('-1');
    window.location.hash = '';
  });
});

describe('(a) LinkedIn scraper keeps a partial run', () => {
  it('writes the queue in a finally block, atomically', () => {
    const src = readFileSync('scripts/linkedin/index.ts', 'utf8');
    expect(src).toMatch(/finally\s*{[^}]*writeJsonAtomic\(OUT/);
  });
});
