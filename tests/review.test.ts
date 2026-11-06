import { describe, expect, it } from 'vitest';
// @ts-ignore no @types/node in this project
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
// @ts-ignore no @types/node in this project
import { tmpdir } from 'node:os';
// @ts-ignore no @types/node in this project
import { join, resolve } from 'node:path';
// @ts-ignore no @types/node in this project
import { spawnSync } from 'node:child_process';
import { acceptEvent, answer, buildEvent, draftFrom, isPending } from '../scripts/review/convert';
import { writeJsonAtomic } from '../scripts/lib/files';
import { extractCandidate } from '../scripts/linkedin/extract';

const proc = (globalThis as any).process;
const post ='Join the Wits Innovation Hackathon in Johannesburg on 14-15 November 2026! Register now.';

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

  it('builds an event from a website submission; blank country stays null, a typed one is uppercased', () => {
    const d = draftFrom(
      { title: 'UCT Code Day', organiser: 'UCT', kind: 'hackathon', mode: 'online', start: '2026-12-01', end: '2026-12-02', url: 'https://uct.ac.za/code' },
      'submission',
    );
    expect(buildEvent(d)).toMatchObject({ country: null, source: 'submission', verified: true });
    expect(buildEvent({ ...d, country: 'za' }).country).toBe('ZA');
  });

  it('prefills registration_closes from a LinkedIn candidate and a submission; `-` clears it', () => {
    const c = extractCandidate('Wits Hackathon, Johannesburg. Applications close 30 September ... 14-15 November', '2026-09-01')!;
    const d = draftFrom({ ...c, link: 'https://www.linkedin.com/feed/update/urn:li:activity:2/' }, 'linkedin');
    expect(d.registration_closes).toBe('2026-09-30');
    expect(buildEvent({ ...d, title: 'Wits Hackathon' }).registration_closes).toBe('2026-09-30');
    expect(buildEvent({ ...d, title: 'Wits Hackathon', registration_closes: answer('-', d.registration_closes) }).registration_closes).toBeNull();
    const s = draftFrom({ title: 'T', organiser: 'o', kind: 'hackathon', mode: 'online', start: '2026-12-01', end: '2026-12-02', registration_closes: '2026-11-20', url: 'https://t.example' }, 'submission');
    expect(s.registration_closes).toBe('2026-11-20');
  });

  it('guesses competition for challenge names', () => {
    expect(draftFrom({ name: 'Data Science Challenge', dates: [], southAfrica: true }, 'linkedin').kind).toBe('competition');
  });

  const draft = { title: 'A Hack', organiser: 'o', kind: 'hackathon', mode: 'online', start: '2026-11-01', end: '2026-11-02', url: 'https://a.example/x' };

  it('accept: replaces a matching unverified event, skips a verified one, adds a new one', () => {
    const list = [] as ReturnType<typeof buildEvent>[];
    expect(acceptEvent(list, draft, '2026-10-29').result).toBe('added');
    // same event found by a different URL: same title, day, mode and country
    const other = { ...draft, url: 'https://elsewhere.example/hack' };
    expect(acceptEvent(list, other, '2026-10-29').result).toBe('skipped');
    list[0] = { ...list[0], verified: false, tags: ['ai'], id: 'devpost-a' };
    const r = acceptEvent(list, other, '2026-10-29');
    expect(r.result).toBe('replaced');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ verified: true, url: 'https://elsewhere.example/hack', tags: ['ai'] });
  });

  it('accept: refuses an event that has already ended', () => {
    expect(() => acceptEvent([], draft, '2026-11-03')).toThrow(/already ended/);
    expect(acceptEvent([], draft, '2026-11-02').result).toBe('added'); // ends today: still on
  });

  it("answer: blank keeps the default, '-' clears it", () => {
    expect(answer('', 'Gauteng')).toBe('Gauteng');
    expect(answer('  ', 'Gauteng')).toBe('Gauteng');
    expect(answer('-', 'Gauteng')).toBe('');
    expect(answer(' KZN ', 'Gauteng')).toBe('KZN');
  });

  it('writeJsonAtomic leaves no .tmp file and creates the folder', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hh-atomic-'));
    try {
      const f = join(dir, 'a', 'b.json');
      writeJsonAtomic(f, { x: 1 });
      expect(JSON.parse(readFileSync(f, 'utf8'))).toEqual({ x: 1 });
      expect(existsSync(`${f}.tmp`)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('npm run review accept: events.json gets the verified event, the queue is accepted, `-` clears a field, updated moves', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hh-accept-'));
    try {
      mkdirSync(join(dir, 'data'), { recursive: true });
      writeFileSync(join(dir, 'data', 'events.json'), '{\n  "_note": "t",\n  "updated": "2020-01-01",\n  "events": [\n  ]\n}\n');
      mkdirSync(join(dir, 'data', 'review'), { recursive: true });
      writeFileSync(join(dir, 'data', 'review', 'submissions.json'), JSON.stringify({
        submissions: [{ title: 'Durban Code Day', organiser: 'DUT', kind: 'hackathon', mode: 'in-person', country: 'za', province: 'Gauteng', city: 'Durban', start: '2036-12-03', end: '2036-12-04', registration_closes: '2036-12-01', url: 'https://dut.example/code' }],
      }));
      // linkedin.json is created empty; fields: title organiser kind mode country province(-) city venue start end registration_closes url prize notes
      const input = `a\n\n\n\n\n\n-\n${'\n'.repeat(8)}`;
      const r = spawnSync(proc.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('scripts/review/index.ts')], { cwd: dir, input, encoding: 'utf8', timeout: 60000 });
      expect(r.status, r.stderr + r.stdout).toBe(0);
      const doc = JSON.parse(readFileSync(join(dir, 'data', 'events.json'), 'utf8'));
      expect(doc.events).toHaveLength(1);
      expect(doc.events[0]).toMatchObject({ title: 'Durban Code Day', verified: true, country: 'ZA', province: null, city: 'Durban', registration_closes: '2036-12-01' });
      expect(doc.updated).not.toBe('2020-01-01');
      expect(JSON.parse(readFileSync(join(dir, 'data', 'review', 'submissions.json'), 'utf8')).submissions[0].status).toBe('accepted');
      expect(existsSync(join(dir, 'data', 'review', 'linkedin.json'))).toBe(true);
      expect(existsSync(join(dir, 'data', 'events.json.tmp'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);

  it('only lists items without a status as pending', () => {
    expect(isPending({})).toBe(true);
    expect(isPending({ status: 'rejected' })).toBe(false);
    expect(isPending({ status: 'accepted' })).toBe(false);
  });
});
