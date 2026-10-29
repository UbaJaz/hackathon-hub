// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EMPTY_FORM, checkForm, submitLinks, submissionJson } from './lib/submit';
import { About, Submit } from './pages';
import Root from './Root';
import { lastUpdated } from './lib/events';

const good = { ...EMPTY_FORM, title: 'Cape Hack & Co', organiser: 'UCT', start: '2026-11-14', end: '2026-11-15', url: 'https://uct.ac.za/hack', city: 'Cape Town' };

afterEach(cleanup);

describe('submit helpers', () => {
  it('accepts a complete form and flags each missing or bad field', () => {
    expect(checkForm(good)).toEqual({});
    const errs = checkForm({ ...EMPTY_FORM, url: 'ftp://x', end: '2026-01-01', start: '2026-02-01', country: 'ZAF' });
    expect(Object.keys(errs).sort()).toEqual(['country', 'end', 'organiser', 'title', 'url']);
    expect(checkForm({ ...good, start: '2026-02-30' }).start).toBeTruthy();
  });

  it('builds an encoded mailto and github issue link carrying the json block', () => {
    const l = submitLinks(good, 'team@example.com', 'me/hub');
    expect(l.mailto.startsWith('mailto:team@example.com?subject=Hackathon%20submission%3A%20Cape%20Hack%20%26%20Co')).toBe(true);
    const body = new URL(l.issue).searchParams.get('body')!;
    expect(body).toContain('"start":"2026-11-14"'); // compact JSON
    expect(l.issue.startsWith('https://github.com/me/hub/issues/new?')).toBe(true);
    expect(new URLSearchParams(l.mailto.split('?')[1]).get('body')).toBe(body);
  });

  it('gives empty links when no target is configured and keeps the contact email out of the json', () => {
    expect(submitLinks(good, '', '')).toEqual({ mailto: '', issue: '' });
    expect(submissionJson({ ...good, contact: 'me@x.com' })).not.toContain('me@x.com');
  });
});

describe('pages', () => {
  it('about explains the mission and invites organisers', () => {
    render(<About />);
    expect(screen.getByText(/hear about hackathons and competitions too late/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Submit a hackathon' }).getAttribute('href')).toBe('#/submit');
  });

  it('submit form shows errors for an empty form and no links', () => {
    render(<Submit email="team@example.com" repo="me/hub" />);
    fireEvent.submit(screen.getByRole('button', { name: 'Prepare submission' }).closest('form')!);
    expect(screen.getByRole('status').textContent).toContain('fix the problems');
    expect(screen.queryByText('Send by email')).toBeNull();
  });

  it('root has a skip link, a sources footer with the data date, and per-page titles', () => {
    window.location.hash = '#/about';
    render(<Root />);
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeTruthy();
    expect(screen.getByRole('contentinfo').textContent).toMatch(/Devpost.*Data last updated \d{4}-\d{2}-\d{2}\./);
    expect(document.title).toBe('About | Hackathon Hub South Africa');
    window.location.hash = '';
  });

  it('lastUpdated accepts only an ISO date', () => {
    expect(lastUpdated({ updated: '2026-10-29' })).toBe('2026-10-29');
    expect(lastUpdated({ updated: 'yesterday' })).toBeNull();
    expect(lastUpdated({})).toBeNull();
  });

  it('root switches pages by hash', () => {
    window.location.hash = '#/about';
    render(<Root />);
    expect(screen.getByRole('heading', { name: 'About Hackathon Hub' })).toBeTruthy();
    window.location.hash = '';
  });
});
