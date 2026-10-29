import { describe, expect, it } from 'vitest';
import { extractCandidate } from '../scripts/linkedin/extract';

describe('extractCandidate', () => {
  it('reads name, dates and place from a typical post', () => {
    const c = extractCandidate(
      "We're excited to announce the Wits AI Hackathon 2026! Join us in Braamfontein, Johannesburg on 14-15 November 2026. Register now.",
    );
    expect(c).toMatchObject({ // toMatchObject: `past` flips once the clock passes 15 Nov 2026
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

  describe('false positives seen in review', () => {
    const place = (t: string) => {
      const c = extractCandidate(`Join our hackathon! ${t}`, '2026-10-29')!;
      return [c.city, c.province, c.southAfrica];
    };
    it.each([
      ['Durham, NC'], ['Our sponsors (EC funded)'], ['Open to MP students'], ['Thanks to George for organising'],
      ['At the Vera Rubin Observatory, Chile'], ['Claremont Colleges teams'], ['Learn RSA encryption'], ['Generate an RSA key'],
    ])('%s is not South African', (t) => expect(place(t)).toEqual([null, null, false]));

    it('still finds codes after a SA city, and ambiguous names with an SA place', () => {
      expect(place('Durban, KZN')).toEqual(['Durban', 'KwaZulu-Natal', true]);
      expect(place('Claremont, Cape Town')).toEqual(['Cape Town', 'Western Cape', true]);
      expect(place('Woodstock, South Africa')).toEqual(['Cape Town', 'Western Cape', true]);
      expect(place('Hosted by RSA universities')).toEqual([null, null, true]);
    });

    it('does not read "may register" as May, or a deadline as the event date', () => {
      expect(extractCandidate('Hackathon: teams of 2-4 may register')?.dates).toEqual([]);
      expect(extractCandidate('Hackathon in May 2026 at UCT')?.dates).toEqual([]); // no day, so no date
      const c = extractCandidate('Applications close 30 September 2026 ... Hackathon on 14-15 November 2026', '2026-10-29');
      expect(c?.dates).toEqual(['2026-11-14', '2026-11-15']);
    });
  });

  it('parses numeric dates, taking the last range', () => {
    expect(extractCandidate('Hackathon 2026/11/14', '2026-10-29')?.dates).toEqual(['2026-11-14']);
    expect(extractCandidate('Hackathon 2026-11-14', '2026-10-29')?.dates).toEqual(['2026-11-14']);
    expect(extractCandidate('Hackathon 14/11/2026', '2026-10-29')?.dates).toEqual(['2026-11-14']);
    expect(extractCandidate('Hackathon 1 Nov 2026, finals 14 Nov 2026', '2026-10-29')?.dates).toEqual(['2026-11-14']);
  });

  it('flags results and old dates as past', () => {
    expect(extractCandidate('We won the hackathon!', '2026-10-29')?.past).toBe(true);
    expect(extractCandidate('Congratulations to the hackathon winners', '2026-10-29')?.past).toBe(true);
    expect(extractCandidate('Hackathon on 1 September 2026', '2026-10-29')?.past).toBe(true);
    expect(extractCandidate('Hackathon on 14 November 2026', '2026-10-29')?.past).toBeUndefined();
  });
});
