import { describe, expect, it } from 'vitest';
import { extractCandidate } from '../scripts/linkedin/extract';

describe('extractCandidate', () => {
  it('reads name, dates and place from a typical post', () => {
    const c = extractCandidate(
      "We're excited to announce the Wits AI Hackathon 2026! Join us in Braamfontein, Johannesburg on 14-15 November 2026. Register now.",
    );
    expect(c).toEqual({
      name: 'Wits AI Hackathon 2026',
      dates: ['2026-11-14', '2026-11-15'],
      city: 'Johannesburg',
      province: 'Gauteng',
      southAfrica: true,
    });
  });

  it('handles month-first dates and province-only places', () => {
    const c = extractCandidate('Cape Peninsula Datathon happening November 7th, 2026 somewhere in the Western Cape.');
    expect(c?.name).toBe('Cape Peninsula Datathon');
    expect(c?.dates).toEqual(['2026-11-07']);
    expect(c?.province).toBe('Western Cape');
    expect(c?.southAfrica).toBe(true);
  });

  it('assumes 2026 when the year is missing and rejects impossible dates', () => {
    expect(extractCandidate('Durban Hackathon on 3 Dec')?.dates).toEqual(['2026-12-03']);
    expect(extractCandidate('Durban Hackathon on 31 Feb 2026')?.dates).toEqual([]);
  });

  it('returns nulls for missing parts and flags non-SA posts', () => {
    const c = extractCandidate('Our hackathon is coming to London on 5 December 2026');
    expect(c).toMatchObject({ name: null, city: null, province: null, southAfrica: false, dates: ['2026-12-05'] });
  });

  it('returns null for posts that are not about an event', () => {
    expect(extractCandidate('Proud to start my new role in Cape Town on 1 November!')).toBeNull();
  });
});
