import { describe, expect, it } from 'vitest';
import { addEvent, buildEvent, draftFrom, isPending } from '../scripts/review/convert';
import { extractCandidate } from '../scripts/linkedin/extract';

const post = 'Join the Wits Innovation Hackathon in Johannesburg on 14-15 November 2026! Register now.';

describe('review conversion', () => {
  it('turns a LinkedIn candidate into a verified, valid event', () => {
    const c = extractCandidate(post)!;
    const d = draftFrom({ ...c, text: post, author: 'Wits', link: 'https://www.linkedin.com/feed/update/urn:li:activity:1/' }, 'linkedin');
    expect(d).toMatchObject({ mode: 'in-person', country: 'ZA', city: 'Johannesburg', start: '2026-11-14', end: '2026-11-15', organiser: 'Wits' });
    const ev = buildEvent({ ...d, title: 'Wits Innovation Hackathon' });
    expect(ev.verified).toBe(true);
    expect(ev.dates_estimated).toBe(false);
    expect(ev.id).toBe('review-wits-innovation-hackathon-2026-11-14');
  });

  it('rejects an incomplete draft with the validation message', () => {
    const d = draftFrom({ name: null, dates: [], link: null, southAfrica: false }, 'linkedin');
    expect(() => buildEvent(d)).toThrow(/invalid event/);
  });

  it('builds an event from a website submission, defaulting country to ZA', () => {
    const d = draftFrom(
      { title: 'UCT Code Day', organiser: 'UCT', kind: 'hackathon', mode: 'online', start: '2026-12-01', end: '2026-12-02', url: 'https://uct.ac.za/code' },
      'submission',
    );
    expect(buildEvent(d)).toMatchObject({ country: 'ZA', source: 'submission', verified: true });
  });

  it('guesses competition for challenge names', () => {
    expect(draftFrom({ name: 'Data Science Challenge', dates: [], southAfrica: true }, 'linkedin').kind).toBe('competition');
  });

  it('does not add an event twice (same id or url)', () => {
    const ev = buildEvent({ title: 'A Hack', organiser: 'o', kind: 'hackathon', mode: 'online', start: '2026-11-01', end: '2026-11-02', url: 'https://a.example/x' });
    const list = [] as (typeof ev)[];
    expect(addEvent(list, ev)).toBe(true);
    expect(addEvent(list, { ...ev, id: 'other' })).toBe(false);
    expect(list).toHaveLength(1);
  });

  it('only lists items without a status as pending', () => {
    expect(isPending({})).toBe(true);
    expect(isPending({ status: 'rejected' })).toBe(false);
    expect(isPending({ status: 'accepted' })).toBe(false);
  });
});
