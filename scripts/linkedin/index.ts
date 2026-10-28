// Hand-run only: `npm run scrape:linkedin`. Opens a visible Chrome with a dedicated profile;
// sign in to LinkedIn once in that window. Results go to data/review/linkedin.json, never events.json.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { extractCandidate, type Candidate } from './extract';

const QUERIES = ['hackathon South Africa', 'hackathon Johannesburg', 'hackathon Cape Town', 'hackathon Durban'];
const MAX_POSTS = 50;
const OUT = 'data/review/linkedin.json';
const PROFILE = '.linkedin-profile';

interface Queued extends Candidate {
  text: string;
  author: string | null;
  link: string | null;
  postedAt: string | null;
  query: string;
  found: string;
}

const pause = (page: { waitForTimeout(ms: number): Promise<void> }) =>
  page.waitForTimeout(3000 + Math.random() * 5000);

const context = await chromium.launchPersistentContext(PROFILE, { channel: 'chrome', headless: false });
const page = context.pages()[0] ?? (await context.newPage());
const old: Queued[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).candidates ?? [] : [];
const seen = new Set(old.map((c) => c.link ?? c.text));
const added: Queued[] = [];
let taken = 0;

try {
  for (const query of QUERIES) {
    if (taken >= MAX_POSTS) break;
    await page.goto(
      `https://www.linkedin.com/search/results/content/?keywords=${encodeURIComponent(query)}&sortBy=%22date_posted%22`,
    );
    await pause(page);
    if (/login|authwall|checkpoint/.test(page.url())) {
      console.log('Not signed in: sign in in the Chrome window, then re-run.');
      break;
    }
    for (let scroll = 0; scroll < 8 && taken < MAX_POSTS; scroll++) {
      // shortcut: LinkedIn's markup changes often; selectors are best guesses, fix by hand if 0 posts
      const posts = await page.$$eval('div.feed-shared-update-v2, [data-urn^="urn:li:activity"]', (els) =>
        els.map((el) => ({
          text: (el.querySelector('.update-components-text, .feed-shared-text')?.textContent ?? '').trim(),
          author: el.querySelector('.update-components-actor__title')?.textContent?.trim().split('\n')[0] ?? null,
          urn: el.getAttribute('data-urn'),
          postedAt: el.querySelector('.update-components-actor__sub-description')?.textContent?.trim() ?? null,
        })),
      );
      for (const p of posts) {
        const link = p.urn ? `https://www.linkedin.com/feed/update/${p.urn}/` : null;
        if (taken >= MAX_POSTS || !p.text || seen.has(link ?? p.text)) continue;
        seen.add(link ?? p.text);
        taken++;
        const c = extractCandidate(p.text);
        if (c) added.push({ ...c, text: p.text, author: p.author, link, postedAt: p.postedAt, query, found: new Date().toISOString() });
      }
      await page.mouse.wheel(0, 1200);
      await pause(page);
    }
  }
} finally {
  await context.close();
}

mkdirSync('data/review', { recursive: true });
writeFileSync(OUT, JSON.stringify({ candidates: [...old, ...added] }, null, 2) + '\n');
console.log(`linkedin: ${taken} posts read, ${added.length} candidates queued in ${OUT}`);
