# Hackathon Hub (Cape Town tech and science events)

Tech and science events in Cape Town for students: a static website listing hackathons, competitions, meetups, talks and workshops for the next 12 months. It opens on a This week view (Cape Town plus online SA events, today to Sunday). Three modes: **Near me** (province, city, radius), **Online in SA**, and **Online worldwide** (only events whose live hours fit 08:00-22:00 SAST). There is no backend or database: events live in `data/events.json` and are bundled into the site at build time.

Unverified events and events with estimated dates carry a visible badge. All times are shown in SAST (Africa/Johannesburg).

**Direction (Dec 2026):** the site is moving from SA hackathons to tech and science events in Cape Town for university students, with high school and professional events included and tagged. Hackathons in SA are too rare to fill it; most good events (founder meetups like Lean Startup, Africa Tech Fest, Coolest Projects, science centre open days, Playtopia, GeekFest) are found by hand. Planned next (stages 21-23 in PLAN.md): more event kinds, audience, price and weekly repeats; a "This week in Cape Town" view; `npm run add` to add an event in under a minute; `npm run week` for a weekly WhatsApp message.

## Setup

Needs Node 20.18 or newer (cheerio and playwright-core require it).

```
npm install
npm run dev        # dev server (Vite), usually http://localhost:5173
npm test           # vitest, fully offline
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ locally
```

## Where the data lives

- `data/seed/events.json` - the hand-collected starting list (not edited by tools).
- `data/events.json` - what the site shows. Scrapers and the review CLI write here. The top-level `updated` date feeds the "Data last updated" footer.
- `data/sources.json` - extra company/university event page URLs for the generic JSON-LD source. Several URLs are best guesses; fix them by hand.
- `data/review/linkedin.json`, `data/review/submissions.json` - review queues (see below).

## Scraping public sources

```
npm run scrape
```

Runs devpost, luma, eventbrite, mlh, zindi, dev.events and the `sites` source, then prints a per-source summary. One failing source does not stop the others. Results are merged into `data/events.json` as `verified: false`; a verified entry is never overwritten, events outside the window (ended, or starting more than a year ahead) are dropped, and stale unverified scraper entries are pruned. Needs network. Commit the data change on its own (`chore(data): ...`).

Source notes (checked 29 Oct 2026): MLH is read from the JSON embedded in `mlh.com/seasons/2027/events`; Zindi from its public API (`api.zindi.world`); dev.events from its JSON-LD. `data/sources.json` lists extra pages for the generic JSON-LD source: only Geekulcha, EDHE and ITWeb are kept, and they carried no Event JSON-LD on that date (so they yield 0 for now). The FNB App of the Year, UKZN, Wits, UCT, UP and Stellenbosch pages were removed because they did not connect, returned 404 or 403.

Some sources may return 0 events until their URLs or markup are checked; read the summary.

## LinkedIn (by hand only)

```
npm run scrape:linkedin
```

Opens real Chrome with a dedicated profile in `.linkedin-profile/` (git-ignored). Sign in once in the window that opens, then re-run. It runs a few content searches, scrolls slowly with random 3-8 s pauses and takes at most 50 posts per run. Candidates go to `data/review/linkedin.json`, never straight to the site.

**Warning:** automated scraping breaks LinkedIn's Terms of Service and can get your account restricted or banned. Use a throwaway or low-stakes account if you can, run it rarely, never in a loop or on a schedule. You use this at your own risk. The post selectors are guesses at LinkedIn's markup and will probably need fixing.

## Reviewing queued items

```
npm run review
```

Walks pending items in `data/review/linkedin.json` and `data/review/submissions.json`. For each: accept (you confirm the fields; it is added to `data/events.json` as `verified: true`), reject, skip or quit. Items are kept with a status so they are never re-queued.

The Submit page builds a `mailto:` link and a GitHub issue link containing a JSON block; paste that block into `data/review/submissions.json` (`{"submissions": [ ... ]}`) as one item to review it.

## Quick add and the weekly message

```
npm run add https://example.org/some-event   # url optional
npm run week            # this week; or: npm run week 2026-12-07
```

`npm run add` fetches the page (20 s timeout) and prefills title, dates, venue and organiser from its JSON-LD Event, or the og: tags. Then it asks each field with the prefill as the default: Enter keeps it, `-` clears it. Defaults: Cape Town, university, free, no repeat. The event is saved as verified with the same atomic write as `npm run review`. If the page can't be read you fill the fields in by hand.

`npm run week` prints a WhatsApp-ready message (`*Title*`, day and time in SAST, place or Online, price, link, grouped by day, repeats included) and writes it to `data/week.txt` (git-ignored). It stays under 4000 characters and says how many events were left out. If `VITE_SITE_URL` is set (https) in your shell, the last line links to the site.

Weekly routine: add events as you find them; every Monday run `npm run week` and paste the message into the WhatsApp group.

## Adding events by hand

Add an object to `data/events.json` (keep `verified: true` only if you checked it yourself):

```json
{
  "id": "my-hackathon-2026",
  "title": "My Hackathon",
  "organiser": "Someone",
  "kind": "hackathon",
  "mode": "in-person",
  "country": "ZA",
  "province": "Gauteng",
  "city": "Johannesburg",
  "start": "2026-11-14",
  "end": "2026-11-15",
  "url": "https://example.com",
  "tags": ["ai"],
  "source": "manual",
  "verified": true,
  "dates_estimated": false
}
```

`kind` is `hackathon` or `competition`; `mode` is `in-person`, `online` or `hybrid`; `country` is a two-letter code or `null` for worldwide. Dates are ISO strings; a date-only `end` means the end of that day. Invalid events are skipped with a console warning, so check `npm test` and the browser console.

## Deploying to Vercel (free)

1. Push the repo to GitHub (you do this yourself).
2. On vercel.com choose "Add New Project", import the repo. Vercel detects Vite: build command `npm run build`, output directory `dist`.
3. Under Environment Variables set `VITE_SUBMIT_EMAIL` (where submissions are emailed) and `VITE_SUBMIT_REPO` (`owner/repo`, for the GitHub issue link). Without them the Submit page shows no links.
4. Also set `VITE_SITE_URL` (your https URL, e.g. `https://hackathons.example.co.za`). It adds `og:url` and `og:image` (`<VITE_SITE_URL>/og.png`) to the page for link previews, and a "More SA hackathons" line to WhatsApp shares. Put a 1200x630 `og.png` in `public/`; the build warns if either is missing. Without a https URL those tags are left out.
5. Optional: `VITE_GOATCOUNTER_URL` (e.g. `https://yourname.goatcounter.com`, exactly that shape) turns on GoatCounter, which counts page views and event/share link clicks without cookies or personal data, and adds a line about it to the About page. Create the free site at goatcounter.com first. Without it nothing is loaded or counted.
6. Deploy.

To refresh the data: run `npm run scrape` locally, commit `data/events.json`, push; Vercel rebuilds. The site drops ended events by the visitor's date, so it stays tidy between rebuilds.

## Roadmap

- Phase 3 (stages 21-23, proposed): Cape Town tech and science events for students; kinds, audience, price, weekly repeats; This week view; quick add; weekly WhatsApp message.
- Later: people subscribe and get each week's events on WhatsApp directly (needs the WhatsApp Business API, opt-in consent under POPIA, and a small backend), other cities, and hosting our own events.
- Check or replace the guessed URLs in `data/sources.json`; verify MLH, Zindi and dev.events parsing against live pages.
- Fix the LinkedIn selectors against the real page; store post dates as ISO.
- A scheduled scrape (GitHub Action) that opens a PR with data changes.
- Per-session schedules so "SA-friendly" is exact for multi-day live events.
- A sitemap.
