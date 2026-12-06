# Notes

## 2026-10-26 - Stage 1: scaffold and data model

Built:
- Vite + React 18 + TypeScript app (`package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`), vitest 2.
- `src/lib/events.ts`: `Event` type, `validateEvent` (throws `invalid event <id>: bad <field>`), `parseEvents(raw, now)` (validate, drop events ended before today in SAST, sort by start then end), `loadEvents(now)` reading `data/events.json`, `todayInSA`.
- `data/events.json`: seed events copied (reformatted) from `data/seed/events.json`; `data/seed/` is left untouched.
- `src/lib/events.test.ts`: 16 tests (validation, sorting, past-event filtering, SA-date edge, real data loads).
- App renders a plain list of titles.

Run: `npm install`, `npm run dev`, `npm test`, `npm run build`.

Notes for next session:
- `npm run scrape` is a placeholder echo until stage 5.
- The "drop past events" filter runs at load time in the browser, so a deployed site filters by the visitor's current date.
- Vitest includes `tests/**/*.test.ts` and `src/**/*.test.{ts,tsx}`; stage 2 needs `@testing-library/react` and a jsdom environment.
- Optional `province`/`city` can be `null` or absent; places.ts (stage 3) should handle both.
- `npm audit` reports 6 vulnerabilities in dev tooling (not addressed).
- Stray `*.onetoc2` OneNote files exist in the folder; they are git-ignored.

## 2026-10-26 - Stage 2: event list UI

Built:
- `src/lib/view.ts`: `formatDate`/`formatRange` (date-only values shown as-is, datetimes shown in SAST with "SAST" suffix), `filterEvents` (query over title/organiser/venue/city/province/tags, plus kind and tag), `splitSections` (happening now vs upcoming, drops events starting after `WINDOW_END` = 2026-12-31), `allTags`.
- `src/components/EventCard.tsx`: title, organiser, dates, location, prize, tags, link out (new tab, `rel=noopener`), kind/mode badges, "unverified" and "dates estimated" badges.
- `src/App.tsx`: search box, kind and tag selects, "Happening now" and "Upcoming" sections. Takes optional `events`/`today` props (used by tests). `src/App.css`: mobile-first, 1/2/3 column grid, no framework.
- `src/App.test.tsx`: 9 tests (helpers + component behaviour with @testing-library/react, jsdom via the `// @vitest-environment jsdom` file comment).

Run/test: `npm run dev`, `npm test`, `npm run build`.

Notes for next session:
- Window end is hardcoded in `view.ts` (`WINDOW_END`); events that run past it but start earlier are still shown.
- Events with a datetime but no offset would be parsed in the viewer's local zone; the seed only has date-only values.
- Stage 4's mode tabs should plug into `App.tsx` by pre-filtering `events` before `filterEvents`.
- Not checked visually in a browser; CSS was only built, not eyeballed.

## 2026-10-26 - Stage 3: mode logic library

Built:
- `src/lib/places.ts`: `PROVINCES` (9), `CITIES` (40, with province and lat/lon), `findCity` (case-insensitive, aliases like Port Elizabeth -> Gqeberha), `findProvince`.
- `src/lib/modes.ts`: `haversineKm`, `nearMe`, `onlineSouthAfrica`, `saFriendly`.
- `src/lib/modes.test.ts`: 17 tests, including 11pm Alaska = 10am SA.

Behaviour to know (stage 4 relies on it):
- `nearMe`: only in-person/hybrid events with country ZA. With `city`: distance from that city to the event's city (event city must be in places.ts, otherwise it drops out). With only `province`: matches the event's province (or its city's province); radius ignored. With neither: all in-person/hybrid SA events. Unknown city/province returns [].
- `saFriendly`: events with a time part use it (event `timezone`, or SAST if absent; explicit offsets win) and are true if the span overlaps 08:00-22:00 SAST. Date-only events with a `timezone` use 09:00-17:00 there on each day (ranges over 7 days are true). Date-only without a timezone are treated as async, so true. Touching the edge (ends 08:00, starts 22:00) is false.
- Mode is not checked inside `saFriendly`; callers filter online first.

TODO / shortcuts: no per-session schedule field, so a multi-day live event with times counts as friendly if any moment is. Not wired into the UI yet (stage 4). Run: `npm test`, `npm run build` (both pass).

## 2026-10-26 - Stage 4: review fixes

Done (items a-h):
- `src/lib/dates.ts`: `toMs`, `wallToUtc`, `addDays`, `isIsoDate`, `todayInSA` (formatToParts; still re-exported from events.ts). A date-only end is the last millisecond of that day in the event's timezone (SAST if none); offset-less times are wall time in the timezone.
- Validation, past-event dropping, sorting, `splitSections` and `formatDate`/`formatRange` all use it; day comparisons use `todayInSA(new Date(ms))`.
- `isDate` is ISO 8601 only; `timezone` is checked with Intl. `parseEvents` warns and skips bad entries. `App.tsx` loads events once at module scope.
- `splitSections`: ZA first (stable), "Happening now" sorted by end ascending. EventCard shows `locationText` (falls back to South Africa / Worldwide), which search also covers.
- `--control-border: #6b7280` is about 4.8:1 on white and 4.5:1 on the page background; a test checks >= 3:1 from App.css.
- places.ts: `joburg` alias and province abbreviations (kzn, gp, ...). Duplicate .gitignore line removed; city count fixed above.
- Tests: 64 pass (`npm test`); `npm run build` passes.

Notes (stage 4): `dates.test.ts` reads `src/App.css` with node:fs (`@ts-ignore`, no @types/node) and must run from the repo root. Not eyeballed in a browser.

## 2026-10-27 - Stage 5: mode UI

Built (all in `src/App.tsx`, `src/App.css`, `src/App.test.tsx`):
- Three tabs (Near me / Online in SA / Online worldwide) as `aria-pressed` buttons in a `role=group` "Mode", each with a count. Counts respect the search/kind/tag filters and the 31 Dec window.
- Near me: province select, city select (limited to the chosen province), radius slider (10-1500 km, step 10, disabled until a city is chosen). Province-only ignores the radius (as `nearMe` does).
- Online in SA = `onlineSouthAfrica`; Online worldwide = every online event where `saFriendly` is true (SA events included).
- Tab, province, city and radius are saved in localStorage under `hackathon-hub:mode`; corrupt or unknown values fall back to defaults, and blocked storage is ignored.
- Empty tab shows "Nothing in this mode." with buttons to the other tabs that have events.
- Tests: 68 pass (`npm test`); `npm run build` passes. Existing App tests now click the "Online in SA" tab first, since Near me is the default tab.

Notes for next session:
- Default tab is Near me with no place chosen, which lists all in-person/hybrid SA events.
- Hybrid events appear only under Near me, never under the online tabs.
- Not eyeballed in a browser; CSS was only built.
- Tests that re-render must call `cleanup()` (not a stale `unmount`) to avoid duplicate DOM.

## 2026-10-27 - Stage 6: scraper framework and Devpost

Built (`scripts/scrape/`):
- `types.ts`: `Source { name, fetch(), parse(raw) }`.
- `pipeline.ts`: `normaliseUrl`, `sameEvent` (same URL, or same start day + equal/contained title), `normalise` (trim, lowercase tags, then `validateEvent`), `dedupe`, `merge`. Merge never touches a verified entry; an unverified one is refreshed only by a scraped event with the same id; any other match counts as a duplicate and is skipped.
- `devpost.ts`: pages through the public API (max 10 pages), parses the display string `submission_period_dates` ("Oct 16 - Nov 10, 2026" etc.) to ISO dates, keeps `Online` and African locations (name -> ISO table), maps SA city/province via places.ts. Ids are `devpost-<subdomain>`; scraped events are `verified: false`.
- `index.ts`: runs all sources (one failing source is logged, not fatal), merges into `data/events.json` (keeps one event per line) and prints a summary.
- `tests/scrape.test.ts` + `tests/fixtures/devpost.json`: 8 tests, offline. `tsx` added as a dev dependency.

Run: `npm run scrape` (needs network), `npm test` (76 pass), `npm run build` passes.

Notes for next session:
- First live run: 90 fetched, 62 kept, 41 added (the rest duplicates of the seed). The data commit also reformats the old seed lines slightly (JSON spacing only).
- The Devpost JSON shape was written from memory of the API (`hackathons[]`, `displayed_location.location`, `submission_period_dates`, `themes`, `prize_amount`); the live run parsed it fine, but the fixture is hand-made, not a saved real response.
- Devpost has no in-person vs hybrid flag; non-online African events are marked `in-person`. Online events get `country: null` (worldwide).
- `scripts/` is only partly in tsconfig (`devpost.ts`, `pipeline.ts`), because there are no @types/node for `index.ts`; it is run by tsx and type-checked only loosely.
- Re-running scrape also re-adds any scraped event you delete by hand from events.json.

## 2026-10-27 - Stage 7: Luma and Eventbrite sources

Built (`scripts/scrape/jsonld.ts`, wired into `index.ts` as `luma` and `eventbrite`):
- `jsonLdEvents(html)`: cheerio, reads every `application/ld+json` block (arrays, `@graph`, `ItemList` > `item`); a broken block is skipped.
- `toEvent`: keeps events whose title/description mention hackathon/datathon/competition/challenge/contest etc.; online (VirtualLocation / OnlineEventAttendanceMode) -> `country: null`; Mixed or virtual+place -> `hybrid`; in-person only when the address country is ZA (other countries dropped). Province/city from `findCity(addressLocality)` then `findProvince(addressRegion)`. Offset-less times in SA events get `timezone: Africa/Johannesburg`. Scraped events are `verified: false`.
- `jsonLdSource`: fetches search pages (1 s pause between requests, a failed page is logged and skipped; throws only if nothing loads). Eventbrite uses `/d/south-africa[--city]/hackathon/` for South Africa, Johannesburg, Cape Town, Durban, Pretoria (the search page itself carries an ItemList of Events). Luma uses `lu.ma/search?q=hackathon <place>` and follows single-segment event links (max 25 pages).
- `cheerio` added as a dependency. `tests/jsonld.test.ts` + 3 HTML fixtures: 7 new tests (83 total pass), `npm run build` passes.

Notes for next session:
- Not run against the live sites. The search URLs and the Luma link pattern are from memory; Luma search is probably client-rendered, so it may return nothing until the URLs/pattern are checked by hand (stage 8's generic JSON-LD source with `data/sources.json` can reuse `jsonLdSource`).
- Fixtures are hand-written in the JSON-LD shape, not saved real pages.
- HTML entities in names/descriptions are not decoded.
- In-person events outside ZA are dropped (unlike Devpost, which keeps Africa).

## 2026-10-27 - Stage 8: review fixes, site

Done (items a-j):
- `validateEvent`: `city/province/venue/prize/notes` must be non-empty string, null or absent; `country` must match `^[A-Z]{2}$` or be null; `isIsoDate` is case-sensitive (lowercase `t`/`z` now give the normal "bad start/end" warning) and round-trips the date part (`2026-02-30` fails).
- `modes.ts`: `onlineSouthAfrica` = online or hybrid with country ZA; new `onlineWorldwide` = online or hybrid, country not ZA, `saFriendly`. `nearMe` with a city also keeps SA events with no/unknown city whose province equals the city's province.
- `App.tsx`: `loadPrefs` drops a saved city outside a non-empty saved province; first visit (no valid saved tab) opens Online in SA, else Near me, else Online worldwide (decided once at mount, on unfiltered events); `role="status"` `<p>` is always mounted and shows either "No events match your search" + Clear filters (filters leave nothing but the tab has events) or "Nothing in this mode" + suggestions; sections are hidden when the tab is empty. The whole app is wrapped in an `ErrorBoundary` (not just the list, because the crash would happen in App's own render) showing "Something went wrong loading events". Online worldwide shows a one-line note about events without times.
- `view.ts` `splitSections`: drops events whose end day is before today; date-only start/end are placed by the date string itself (what the card shows), datetimes by SAST day.
- Tests: 117 pass (`npm test`), `npm run build` passes. New tests for every item in `events.test.ts`, `modes.test.ts`, `App.test.tsx`.

Existing assertions deliberately changed:
- `regression.test.tsx` K10: only added a saved `tab: 'near'` to the setup (a first visit now lands on the first non-empty tab, so the empty-state check needs the empty Near me tab pinned). Assertions unchanged. K3a/K3b/K3c untouched.
- `modes.test.ts`: `onlineSouthAfrica` now includes the hybrid ZA event; `nearMe` Cape Town radius result now also includes `wc-only` (same province, no city).
- `App.test.tsx`: tests that relied on Near me being the default now click/save the tab; Online worldwide count 2 -> 1 (ZA events no longer double-counted); "corrupt prefs" now expects Online in SA; the "Nothing here." x2 test became the no-match/Clear filters test.
- `events.test.ts` loadEvents test: uses `toMs`, no `> 20` count.

Notes: hybrid events with country null count as Online worldwide if saFriendly. Not eyeballed in a browser.

## 2026-10-27 - Stage 9: review fixes, scraper pipeline and Devpost

Done (items a-h), in `scripts/scrape/` and `tests/scrape.test.ts`:
- `isHttpUrl` (uses `URL.canParse`) in pipeline.ts, used by Devpost and JSON-LD; Devpost `parse` and `eventsFromHtml` wrap each item in try/catch.
- `sameEvent`: same URL, or same SAST start day + mode + country + title key (lowercase, years and hackathon/hack/challenge/competition/the removed; falls back to the plain title if nothing is left). Containment rule removed.
- `merge`: id lookup first, `sameEvent` only if no id matches.
- `index.ts`: `inWindow` filters scraped events (start <= 2026-12-31, end not before today SAST); `prune` removes unverified entries whose `source` is `devpost.com`, `luma` or `eventbrite` (`SCRAPER_SOURCES`; seed sources like "eventbrite.com search listing" are untouched) that are out of the window; output sorted by start; other top-level keys kept; file written only if the text changed.
- Tags: `normaliseTags` map (machine-learning/ai, machine-learning -> ai; beginner -> beginner-friendly; e-commerce/retail -> ecommerce; low/no-code -> no-code) used by `normalise` and applied to existing events.json entries on the next `npm run scrape`.
- Devpost: pages until `meta.total_count` or an empty page (cap 60); skips `invite_only`; prize kept only with a non-zero digit; place found by scanning every comma part with findCity/findProvince; a known SA city/province whose last part is also a known place (no country) means ZA.
- W3Node url fixed in `data/seed/events.json` and `data/events.json` (separate `fix(data)` commit).

**This changes stage 6:** Devpost no longer keeps in-person events elsewhere in Africa (e.g. Nairobi), since they cannot appear in any tab; only online and South African in-person events are kept. The AFRICA country table was removed.

Tests: 128 pass (`npm test`), `npm run build` passes. Changed assertions: only in `tests/scrape.test.ts` (Nairobi no longer kept). `src/regression.test.tsx` untouched; K3a/K3b/K3c pass.

Notes: `npm run scrape` was NOT run against the live sites this stage, so events.json has not yet been pruned or tag-normalised (it happens on the next run; stage 10 runs it). Only the W3Node URL changed in data.

## 2026-10-27 - Stage 10: review fixes, Luma and JSON-LD

Done (items a-d):
- Luma now fetches `https://luma.com/capetown` and `https://luma.com/joburg` (ItemList parsed directly; a 404/empty page is skipped, the source only fails if no page loads). `LUMA_LINK` is exported; `/discover`, `/pricing`, `/capetown`, `/joburg` are rejected. Luma fixtures replaced with ItemList-shaped HTML (offsets in times): `luma-city.html`, `luma-event.html`, `luma-online.html`.
- `toEvent`: `eventAttendanceMode` decides mode first (Online + a Place = online, country null; Mixed = hybrid; Offline = in-person); string `location`/`address` scanned by comma parts with findCity/findProvince; `addressCountry` ZA/RSA/South Africa/Country object; a known SA city/province with no country means ZA; `mainEntity` and `subEvent` are walked. Relevance is tested on the title only: hackathon words, or competition/challenge/contest/olympiad plus a tech word (ai, ml, code, data, developer, robotics, software, cyber, engineering, tech). 'Durban Wine Tasting' (description says competition) is dropped.
- `eventLinks` now follows only same-origin links (the first live run tried `https://x.com/<handle>` because Luma pages link out).
- places.ts: suburb aliases (Braamfontein, Rosebank, Sandton, Midrand, Randburg, Fourways -> Johannesburg; Hatfield, Centurion -> Pretoria; Rondebosch, Claremont, Woodstock, Observatory, Bellville -> Cape Town; Umhlanga, Westville -> Durban). Side effect: `findCity('Sandton'|'Midrand'|'Centurion')` now returns Johannesburg/Pretoria, so picking those in the Near me city select measures from the parent city (they stay in CITIES for the dropdown). Not changed further.
- Tests: 134 pass (`npm test`), `npm run build` passes. No assertion in `regression.test.tsx` changed; K3a/K3b/K3c untouched.

Live `npm run scrape` (27 Oct), first run (before the same-origin fix):
```
devpost: 174 fetched, 76 kept
  luma: https://x.com/afosterfinley: HTTP 404
luma: 12 fetched, 0 kept
eventbrite: 5 fetched, 0 kept
window: 9 scraped events ended or start after 2026-12-31
prune: 6 stale scraped entries removed
merge: 14 added, 3 updated, 22 duplicates skipped, 79 total
wrote data/events.json
```
Second run after the fix (data already up to date):
```
devpost: 174 fetched, 76 kept
luma: 8 fetched, 0 kept
eventbrite: 5 fetched, 0 kept
window: 9 scraped events ended or start after 2026-12-31
prune: 0 stale scraped entries removed
merge: 0 added, 0 updated, 22 duplicates skipped, 79 total
```
**Luma found 0 relevant events** (8 pages fetched, none were hackathons in SA/online; expected, as these are "popular events"). Eventbrite also kept 0 live (5 pages fetched). events.json committed separately as `chore(data)`.

Not done / risks: Luma live ItemList shape was not re-inspected beyond the plan's description; the title-only relevance filter may drop a hackathon whose title lacks the keyword.

## 2026-10-28 - Stage 11: more sources

Built (`scripts/scrape/more.ts`, wired into `index.ts`; `npm run scrape` now runs devpost, luma, eventbrite, mlh, zindi, dev.events, sites):
- `mlh`: parses `https://mlh.io/seasons/2027/events` (`.event-wrapper` cards) with cheerio; keeps digital-only (online) and South African in-person events.
- `zindi` (`https://zindi.africa/competitions`; the plan said zindi.world, which I did not use) and `dev.events` (`https://dev.events/AF`) reuse `jsonLdSource`. New `always` option skips the hackathon-keyword test for Zindi, since every Zindi listing is a competition.
- `sites`: generic JSON-LD source whose page URLs come from `data/sources.json` (`{sites:[{name,url}]}`, read at fetch time; a missing file fails only this source). The normal title relevance test applies.
- A failing page or source is logged and skipped (per page in `jsonLdSource`, per source in `index.ts`).
- `SCRAPER_SOURCES` (pipeline.ts) now includes mlh, zindi, dev.events, sites, so stale unverified entries from them are pruned.
- Tests: `tests/sources.test.ts` + fixtures `mlh-season.html`, `zindi.html`. 139 pass (`npm test`); `npm run build` passes.

Not verified / TODO:
- NOT run against the live sites this stage (the plan doesn't ask for it). The MLH markup, and whether Zindi and dev.events pages carry JSON-LD, are from memory; fixtures are hand-written. Some sources may keep 0 until checked by hand: run `npm run scrape` and read the summary.
- The URLs in `data/sources.json` are best guesses and several are probably wrong; fix them by hand. The generic source only finds schema.org Event JSON-LD, not plain HTML listings.
- `sites` events get ids `sites-<slug>`; organiser comes from the JSON-LD, else `sites`.

## 2026-10-28 - Stage 12: LinkedIn review queue

Built (`scripts/linkedin/`):
- `extract.ts`: pure `extractCandidate(text)` -> `{name, dates[] (ISO), city, province, southAfrica}` or `null` if the text has no hackathon/competition word. Handles "14-15 November 2026", "November 7th, 2026", missing year (assumed 2026), rejects impossible dates; places via `findCity`/`findProvince` (aliases/suburbs work).
- `index.ts` (`npm run scrape:linkedin`, by hand only): `playwright-core` with `channel: 'chrome'`, persistent profile `.linkedin-profile/` (already git-ignored), 4 content searches, up to 8 scrolls each with random 3-8 s pauses, max 50 posts per run. Appends candidates (text, author, link, postedAt, query, found) to `data/review/linkedin.json` (`{candidates: []}`), de-duplicated by link/text; never touches events.json.
- `playwright-core` added as a dependency; `tests/linkedin.test.ts`: 5 tests. 144 pass (`npm test`), `npm run build` passes.

First use: run `npm run scrape:linkedin`, sign in to LinkedIn in the Chrome window that opens, then re-run if it stopped for login.

Not verified / TODO:
- The browser part was NOT run (not tested by design, and no login here). The CSS selectors for posts, author and date are guesses at LinkedIn's markup and will likely need fixing; post date is LinkedIn's relative text ("2w"), not an ISO date. Only post text that mentions an event word is queued.
- Name extraction needs capitalised words before the keyword; "the hackathon" gives `name: null`.
- Scraping LinkedIn breaks its ToS and can get the account restricted; keep runs rare.
- `data/review/linkedin.json` is not git-ignored (a review queue the owner may want to commit); stage 13's `npm run review` should read it.

## 2026-10-28 - Stage 13: review and submit flow

Built:
- `npm run review` (`scripts/review/index.ts`, logic in `convert.ts`): walks pending items in `data/review/linkedin.json` (`candidates`) and `data/review/submissions.json` (`submissions`, create it by hand). Per item: accept / reject / skip / quit. Accept prompts for title, organiser, kind, mode, country, province, city, start, end, url (defaults pre-filled from the item), validates with `validateEvent`, appends a `verified: true` event (id `review-<slug>-<start>`) to `data/events.json`, and sets `status: 'accepted'` on the queue item. Reject sets `status: 'rejected'`. Items are kept (not deleted) so the LinkedIn scraper's link de-dupe never re-queues them. Duplicate id/URL is not added twice.
- Site: `src/Root.tsx` (hash routes `#/`, `#/submit`, `#/about`, nav bar; `main.tsx` now renders Root, App itself is unchanged), `src/pages.tsx` (About, Submit), `src/lib/submit.ts` (`checkForm`, `submitLinks`). The Submit form builds a `mailto:` link and a GitHub new-issue link whose body contains a JSON block of the event fields; paste that block into `submissions.json` as one item to review it.
- Tests: `tests/review.test.ts`, `src/submit.test.tsx`. 156 pass (`npm test`); `npm run build` passes.

Owner must do:
- Set `VITE_SUBMIT_EMAIL` and `VITE_SUBMIT_REPO` (`owner/repo`) at build time (e.g. in Vercel env vars). Unset, the Submit page says submissions are not configured and shows no links. I did not hardcode your email.

Not verified / shortcuts:
- The `review` CLI's prompt loop was not run interactively (only the pure conversion functions are tested). Not eyeballed in a browser.
- Review writes events appended at the end; the next `npm run scrape` re-sorts them. The scraper's prune only touches scraper sources, so `review`/`submission`/`linkedin` events survive.
- Accepted LinkedIn items get no tags; add by hand if wanted. No `.gitignore` change (submissions may contain organiser data; the contact email is not put in the JSON block).

## 2026-10-29 - Stage 14: polish

Built:
- `index.html`: description, theme-color, Open Graph/Twitter tags (no og:image or og:url: the deployed URL isn't known; add both after deploying), SVG favicon (`public/favicon.svg`), a "Loading hackathons…" placeholder inside `#root` and a `<noscript>` message.
- `Root.tsx`: skip link (script-focuses `<main>`, since a `#main` href would clash with hash routing), per-page `document.title`, footer crediting sources with "Data last updated <date>".
- `events.json` has a new top-level `"updated"` date; `lastUpdated()` in `events.ts` reads it. `npm run scrape` sets it to today only when the written data changed.
- CSS: `:focus-visible` outlines, reduced-motion-aware smooth scroll. Existing colours already pass contrast (control border 4.5:1+, accent on white fine); not re-measured further.
- Empty and error states already existed (stage 8); the "loading" state is only the static placeholder, since data is bundled.
- Tests: 158 pass (`npm test`); `npm run build` passes and `dist/` contains index.html and favicon.svg.

Not verified: `npm run preview` was not started (no long-running server in this session), only the dist output was checked; not eyeballed in a browser or with a screen reader. The footer source list is hand-written, not generated from the scrapers.

## 2026-10-29 - Stage 15: finish and hand over

Built: `README.md` (what it is, setup, `npm run dev`, scraping, LinkedIn by hand with ToS/ban warning, reviewing, adding events by hand, Vercel deploy, roadmap). Final `npm test` (158 pass) and `npm run build` both pass. No code changed.

### Handover for the owner

Run: `npm install`, `npm run dev`. Deploy steps are in the README. Nothing has been pushed.

**Do before launch**
- Set `VITE_SUBMIT_EMAIL` and `VITE_SUBMIT_REPO` in Vercel, or the Submit page shows no links.
- After deploying, add `og:url` and `og:image` to `index.html`.
- Run `npm run scrape` once more close to launch and read the summary (Luma and Eventbrite found 0 relevant events on 27 Oct; MLH, Zindi, dev.events and `data/sources.json` URLs have never been run live; the sources.json URLs are guesses).
- Never eyeballed in a browser or with a screen reader; `npm run preview` was never started. Open the site and click through all three tabs, Submit and About.
- `npm run review` and `npm run scrape:linkedin` were never run interactively; LinkedIn selectors are guesses.

**Unverified seed events (8 of 30 in `data/seed/events.json`, `verified: false`) - please check each:**
1. `fnb-app-of-the-year-hackathon-2026` - FNB App of the Year Hackathon (from a LinkedIn post of 25 Oct); dates 23-26 Oct estimated, so it has probably already ended; consider removing.
2. `w3node-cape-town-2026` - W3Node, 12-14 Nov; dates not estimated, URL fixed in stage 9 from the live Eventbrite listing.
3. `edhe-waste-innovation-challenge-2026` - EDHE Waste Innovation Challenge; 1-31 Dec estimated (expressions of interest open 1 Dec); public universities only.
4. `huawei-ict-competition-2026-2027-southern-africa` - registration window estimated from other regions; confirm with your Huawei ICT Academy.
5. `atf-ai-challenge-2026` - ATF AI Challenge, Aug 2026-Apr 2027 estimated; open to Ghana, Nigeria, Kenya, South Africa.
6. `african-youth-ai-robotics-2026` - Presidential African Youth in AI and Robotics; deadline not found, dates estimated.
7. `international-ai-startup-challenge-2026` - 2 Nov-20 Dec; dates not flagged as estimated but the source is a scholarship aggregator (linkforscholarship.com), so check the organiser's own site.
8. `waicy-2026` - WAICY, 4-6 Dec; dates not flagged as estimated; check waicy.org.

The other 22 seed events are Devpost listings marked verified; they were read from Devpost, but dates may have shifted. `data/events.json` also holds scraper-added events (all unverified) from stage 6/10 runs.

Shortcuts/known limits: see the "Not verified" lists in earlier sections. `npm audit` reports dev-tooling vulnerabilities (not addressed).

## 2026-10-29 - Stage 16: review fixes, data safety, review CLI and submit

Done (a-h):
- (a) `scripts/lib/files.ts`: `writeJsonAtomic` (`.tmp` + rename, creates the folder), `readJson`, `saveEvents` (one-event-per-line layout; moves `updated` to today only if the text changed). Used by the scraper, review CLI and LinkedIn scraper. Review writes events.json first, then the queue, after every accept/reject. LinkedIn saves candidates in `finally`.
- (b) `acceptEvent` in `scripts/review/convert.ts`: matches by id or `sameEvent`; unverified match is replaced (old tags kept if the new build has none), verified match is skipped with a message; ended events are refused. `-` clears a prefilled answer (`answer()`); venue, prize, notes are prompted; blank country stays null, typed country is uppercased. The CLI now reads stdin through the readline async iterator (`rl.question` drops piped lines) and exits cleanly on EOF; it also shows the `past` flag if a queue item has one (stage 17 will set it).
- (c) `validateEvent` url: `new URL`, http(s), host.
- (d) `data/review/` and `*.json.tmp` git-ignored; nothing was tracked there. CLI creates the queue files.
- (e) Submit: email only in the mailto body; compact JSON; country uppercased/null; notes `maxLength` 500 (also checked); `Copy details` button when mailto >1900 or issue >7500 (the copied text never contains the email); longer backtick fence when notes contain backticks; `VITE_SUBMIT_REPO` checked against the regex (the email too, to stop `?cc=` injection); `<Submit email repo>` props default to the env; no target = "Submissions are not open yet" and a warning during `vite build` only.
- (f) Footer from `creditedSources()` + "and organiser submissions"; `updated` in events.json set to 2026-10-27.
- (g) Focus moves to the h1 on route change (not on first load); submit form has one summary alert, `aria-invalid`/`aria-describedby`, focus on the first bad field, "Links ready" in the status line; the form is `noValidate` so the summary shows instead of the browser's bubbles.
- (h) README says Node 20.18+.

`npm run build` passes (with the no-target warning); `npm run preview` was started and `/` and `/favicon.svg` returned 200 (HTML with `#root`, `image/svg+xml`). Not eyeballed in a browser.

Tests: 187 pass (`npm test`). New: `src/stage16.test.tsx`, plus cases in `tests/review.test.ts` (including a CLI accept run with piped stdin).
Existing assertions deliberately changed (none in regression/regression2): `tests/review.test.ts` "defaulting country to ZA" now expects null; its `addEvent` test became the `acceptEvent` test (addEvent was removed); `src/submit.test.tsx` JSON expectation is compact, and the empty-form test passes `email`/`repo` props. K3a/K3b/K3c untouched.

Notes: the LinkedIn `finally` test is a source-text check (the browser part still isn't run). The credited-source names map by substring of each event's `source`; unknown sources show as "organiser and university pages".

## 2026-10-29 - Stage 17: review fixes, live sources and LinkedIn extraction

Done (a-h), in `scripts/scrape/more.ts`, `jsonld.ts`, `devpost.ts`, `scripts/linkedin/extract.ts`:
- (a) MLH: `mlhEvents` parses `props.upcomingEvents` from `<script data-page="app">` at `https://www.mlh.com/seasons/2027/events`. digital -> online (country null); physical/hybrid_physical -> in-person/hybrid only when `mlhPlace` says South Africa (last part 'South Africa'/'ZA', or exactly a known city + its full province name). Url = `websiteUrl` if http(s), else `https://www.mlh.com` + `url`; id `mlh-<slug>`. Fixture `tests/fixtures/mlh-season.html` rewritten (includes Durham NC, Bethlehem PA, Worcester MA, Newcastle).
- (b) Zindi: `zindi` is now a custom source over `api.zindi.world/v1/competitions` (50 per page, stops on a short page, cap 10), `zindiEvents` filters/maps per the plan. Fixture `tests/fixtures/zindi.json` (`zindi.html` removed). `jsonLdSource`'s `always` option is now unused by the sources but kept (still tested).
- (c) dev.events left alone. (d) `data/sources.json` now has only Geekulcha, EDHE and ITWeb, with the reason in `_note` and the README; `tests/sources.test.ts` needs only 1 URL.
- (e) JSON-LD ids are `<source>-<host>-<path>` slugified (e.g. `sites-wits-ac-za-events-hackathon`), so the doubled prefix on luma/eventbrite ids (`luma-luma-com-...`) is deliberate. Existing luma/eventbrite entries in events.json under old ids are matched by URL via `sameEvent` or pruned when stale.
- (f) `AbortSignal.timeout(20000)` on every scraper fetch (jsonld `get`, devpost, zindi); tested.
- (g) `extractCandidate(text, today = todayInSA())`: codes (`GP`, `KZN`...) only as `<SA city>, XX`; Observatory/Claremont/Woodstock/George only when followed by `, <SA city/province/South Africa>`; `RSA` uppercase whole word not before encryption/key; `May` only capitalised; dates after close/closes/deadline/apply by/register by skipped; only the last date range is returned in `dates`; `2026/11/14`, `2026-11-14`, `14/11/2026` parse; `past: true` (only present when true) for 'we won', 'congratulations' or a last date before today. The review CLI already printed the `past` flag (stage 16). Tests use every false positive from the review.

Assertions deliberately changed: `src/regression2.test.tsx` — the Zindi test now feeds an API-shaped page (same intent: no hackathon keyword needed) and the MLH test builds the new JSON page (Joburg kept as ZA, Lagos dropped). The JSON-LD competition fixture stays for the dev.events/sites checks. `tests/linkedin.test.ts` first test uses `toMatchObject` (a `past` key appears once 15 Nov 2026 has gone by). `tests/jsonld.test.ts` / `scrape.test.ts` id expectations follow the new id format. K3a/K3b/K3c untouched.

Tests: 205 pass (`npm test`), `npm run build` passes.

Live `npm run scrape` (29 Oct):
```
devpost: 173 fetched, 75 kept
luma: 7 fetched, 0 kept
eventbrite: 5 fetched, 2 kept
mlh: 1 fetched, 0 kept
zindi: 10 fetched, 0 kept
dev.events: 1 fetched, 0 kept
sites: 3 fetched, 0 kept
window: 10 scraped events ended or start after 2026-12-31
prune: 5 stale scraped entries removed
merge: 3 added, 4 updated, 23 duplicates skipped, 77 total
```
**Sources that still return 0:** luma (popular city events, no hackathons), mlh, zindi, dev.events, sites.
- MLH: parsing works against the live page (63 upcoming events, formats physical/hybrid_physical only), but none are digital or in South Africa today, so 0 is correct.
- Zindi: the API answers, but anonymously it returns only closed competitions (465 of 515 paged; `meta.open_count` is 7). `?status=open` reports 7 but returns an empty `data`, so the open ones seem to need a signed-in request. 0 kept is therefore the API's limit, not a parse bug; a Zindi login/token would be needed (not attempted).
- dev.events keeps 0 conferences (correct); sites: Geekulcha, EDHE, ITWeb load but have no Event JSON-LD.
- Eventbrite kept 2 this time.

Housekeeping: `scripts/probe.ts` is an untracked scratch file I could not delete (rm was denied); it is an empty module, delete it. Date-only MLH values are ISO datetimes with Z (midnight UTC), shown in SAST.

## 2026-11-05 - Stage 18: rolling 12-month window

Built:
- `src/lib/view.ts`: `WINDOW_END` is gone; `windowEnd(today)` returns the same day one year later (29 Feb -> 28 Feb). `splitSections`, `inWindow` (pipeline.ts) and the scrape log line use it. `grep WINDOW_END src scripts` is empty.
- Header now reads "Hackathons and competitions for the next 12 months. Times in SAST."; README line 3 and the scrape paragraph no longer name 31 Dec 2026.
- `scripts/linkedin/extract.ts`: `DEFAULT_YEAR` deleted. A year-less date takes the earliest of year(today)-1, year(today), year(today)+1 that is no more than 60 days before `today`. A range uses the first day's year. A range whose end month is earlier ('30 Dec - 2 Jan') ends in the next year, which needed the day-first regex to accept "30 Dec - 2 Jan" (month before the dash). A written year is kept. `past` works from the inferred date.
- New `src/lib/window.test.ts` (jsdom; 9 tests) covers everything listed in the plan, including the 22:30Z Dec->Jan SAST rollover with fake timers restored in `afterEach`.

Assertions deliberately changed:
- `src/regression.test.tsx` K8: title says "rolling window"; 'Next Year' event now 2027-10-27 to 2027-10-28. K9, K3a, K3b, K3c untouched.
- `src/App.test.tsx`: the split test is renamed "...after the rolling window end"; the 'Too Far' event moved to 2027-11-15/16 (today 2026-10-26, so the window ends 2027-10-26); header assertion is `/for the next 12 months/`.
- **Not in the plan's allowed list:** `src/regression2.test.tsx` "assumes 2026 for a missing year even when the clock says 2027" asserted exactly the shortcut this stage removes (3 Dec seen on 2027-03-01 must now be 2027-12-03). I renamed it ("infers the year from the clock...") and changed both expected values to `2027-12-03`. Please check you agree.
- `tests/scrape.test.ts` window test: its out-of-window event moved from 2027-01-02 to 2027-11-02 (today 2026-11-01), same intent.

Tests: 214 pass (`npm test`), `npm run build` passes. `scripts/scrape/index.ts` is not type-checked by tsc or imported by tests, so its import change was checked by grep only.

**Owner must run `npm run scrape` after this lands.** Earlier scrapes dropped scraped events starting after 31 Dec 2026, and those don't come back unless a scrape fetches them again.

## 2026-11-06 - Stage 19: WhatsApp sharing, link previews and click counts

Built:
- (a) `vite.og.ts` (`ogTags`, `ogPlugin`), wired into `vite.config.ts` with `VITE_SITE_URL` from `loadEnv`. `transformIndexHtml` inserts `og:url`, `og:image` (`<url>/og.png`), width 1200, height 630 only when the url is https; otherwise nothing is added and no `%VITE_` text can appear. The build warns when the url is unset/not https and when `public/og.png` is missing. `index.html` now has `twitter:card` `summary_large_image`. **The owner must make `public/og.png` (1200x630).** The plugin lives in its own file so `tests/og.test.ts` can import it without the whole config.
- (b) `EventCard`: 'Share on WhatsApp' link (name 'Share <title> on WhatsApp', `_blank`, `rel=noopener`) to `https://wa.me/?text=` + `encodeURIComponent('<title> (<range>) <url>')`, plus '\nMore SA hackathons: <site>' when `VITE_SITE_URL` is https.
- (c) Event link `rel` is `noopener` only. The `pages.tsx` issue link keeps `noopener noreferrer`.
- (d) `src/lib/track.ts`: `track(path, event=false)` (try/catch, no-op without GoatCounter), `loadGoatCounter()` (called first in `main.tsx`: sets `window.goatcounter = {no_onload: true}`, then appends the script only for `^https://[a-z0-9-]+\.goatcounter\.com$`), `goatcounterUrl()`, `siteUrl()`. `Root.tsx` tracks `/#/<route>` on load and each hashchange. Event link click: `click-za-<id>` (country ZA) or `click-<id>`; share click `share-<id>`; all with `event=true`, never preventDefault.
- (e) About shows the GoatCounter line only when `goatcounterUrl()` is set. README documents both env vars.

Tests: 232 pass (`npm test`), `npm run build` passes (warns about missing env vars and og.png, as intended). New: `tests/og.test.ts`, `src/stage19.test.tsx`.

Assertion changes: none. `grep noreferrer` found only the two source links (EventCard, pages.tsx) and no test asserting it; `App.test.tsx` only checks the event link's rel contains `noopener`, which still holds. K3a/K3b/K3c untouched; regression tests unchanged.

Notes: env is read with literal `import.meta.env.X` inside functions (the cast style used in `submit.ts` is not visible to `vi.stubEnv`). The og plugin also runs under `vite dev`, so the warnings show there too. The share link text uses the event's own `formatRange`. Not eyeballed in a browser; GoatCounter was not loaded against the real service.

## 2026-11-06 - Stage 20: registration deadlines and add-to-calendar

Built:
- (a) `registration_closes?: string | null` on `Event`. `validateEvent` accepts null/absent, otherwise needs `YYYY-MM-DD` only (a datetime fails), a real date (`isIsoDate`), and not after the event's end day in SAST (equal is fine). Bad value gives the usual `invalid event <id>: bad registration_closes` warning. Data files untouched.
- (b) `EventCard` takes a required `today` prop (Hub passes it via `Section`; no clock read in the card). Shows 'Registration closes <formatDate>', 'Closing soon' from today to today+7 inclusive, 'Registration closed' when the date is before today. Nothing when absent/null. Past-event cards never show up anyway, because ended events are filtered out earlier.
- (c) `src/lib/calendar.ts` `googleCalendarUrl(e, today)`. Reminder (label 'Remind me to register', all-day on the deadline, title `Register: <title>`) when `registration_closes >= today`, else 'Add to calendar' for the event. Date-only dates are all-day with an exclusive end (31 Dec -> `20270101`); datetimes are UTC `YYYYMMDDTHHMMSSZ` via `toMs` in the event timezone. Location 'Online' for online events, else venue, city, province, country joined. Link opens in a new tab with `rel="noopener"`. No .ics.
- (d) Submit form field 'Registration closes (optional)' (blank -> null in `submissionJson`; the form rejects an invalid date or one after the end date). Review CLI: `Draft`, the prompt list and `buildEvent` carry it, `-` clears it, a LinkedIn candidate and a submission both prefill it. `extractCandidate` returns `registration_closes`: the last date written after a deadline word, using the stage 18 year rule; the event dates are unchanged.
- (e) `src/stage20.test.tsx` (validation, badges, calendar URLs, Submit, extractor incl. 'Applications close 30 September ... 14-15 November' on 2026-09-01) plus a draft prefill test in `tests/review.test.ts`.

Tests: 252 pass (`npm test`), `npm run build` passes (tsc clean).

Assertion changes:
- `tests/review.test.ts` CLI accept test: the piped stdin gets one more blank line because there is one more prompted field (registration_closes), and it now checks the field survives accept. Same intent.
- `src/stage19.test.tsx`: the card helper passes `today` (new required prop). No assertion changed.
- `src/regression.test.tsx`, `src/regression2.test.tsx`, K3a/K3b/K3c: untouched.

Notes: the extractor stores the deadline only when the date is in a deadline context, so a post with a deadline but no event date still returns `registration_closes` with empty `dates`. A deadline after the (inferred) event end is caught by the review CLI's `validateEvent`, not the extractor. Not eyeballed in a browser; the Google Calendar link format was not opened against the live service.

## 2026-12-03 - Stage 21: broader events (kinds, audience, price, repeats)

Built:
- `src/lib/events.ts`: `KINDS` now has 9 kinds; optional `audience` (non-empty array of `high-school | university | professional`, absent = university), `price` ('free', a string up to 30 chars, or null), `repeats` (`{every:'week', day:'mon'..'sun', time?:'HH:MM', until?:date}`); each fails with the usual 'invalid event <id>: bad <field>' warning. `parseEvents` keeps a repeating event until its `until` day has passed (its first dates may be long past).
- `src/lib/repeats.ts`: pure `occurrences(event, today, windowEnd)`: first matching weekday on or after max(start day, today), each with the event's own duration (date-only stays date-only; with a `time`, or a datetime start, it is a SAST datetime), stops at `until` or the window end. A non-repeating event comes back as `[event]`. `start`/`end` of a repeating event describe its first occurrence.
- UI: Kind filter lists all kinds; new Audience select (University default, High school, Professional, All) and 'Free only' checkbox; cards show a Free/price badge, audience tags and 'Every Wednesday 18:00'; repeating events are removed from Happening now/Upcoming and listed once, at their next date, in a 'Repeating events' section (they count in the tab totals). Search covers kind, audience and price. The default audience filter counts as "not filtered" for the 'No events match' message only when it is University.
- Data: both data files now carry `audience` on every event (old free text mapped: students -> university, 'high school'/'ages 6-18' -> high-school, professionals -> professional; WAICY, the International AI Startup Challenge, Redshifted Cortex and the Webb Schools sparkathon are high-school only). Layouts kept.
- Submit form: kind list, audience, price, repeat weekday and time; `submissionJson` emits `audience: [x]`, `price` (null when blank) and `repeats` (null when none). Review CLI: `draftFrom`/`buildEvent` carry them; fields `audience` (comma list), `price`, `repeat_day`, `repeat_time`, `repeat_until` are asked after the old ones, `-` clears.

Tests: 279 pass (`npm test`), `npm run build` passes. New: `src/stage21.test.tsx` (27 tests: each field valid/invalid, month-boundary expansion, until, window end, timed repeats, filters, cards, page sections, submit form, review convert, data migration).

Assertion changes: none. `src/regression.test.tsx` and `src/regression2.test.tsx` untouched.

Shortcuts and notes:
- The new review prompts come last and keep their prefill if piped stdin ends, because the existing CLI accept test pipes a fixed number of lines and I may not edit that test.
- The submit form takes one audience only (a select); the CLI takes several (comma-separated).
- `saFriendly`/`nearMe` still read a repeating event's first start/end, so the 'Online worldwide' hours check uses those. Weekly repeats only; no 'every 2 weeks'.
- The old high-school events are hidden by default now (Audience: University); choose All to see them. Not eyeballed in a browser.

## 2026-12-03 - Stage 22: Cape Town first and a This week view

Built:
- `src/lib/week.ts`: `weekEnd(today)` (coming Sunday, or today if Sunday) and `weekView(events, today)`: `week` = Cape Town (50 km) in-person events plus online SA events running today..Sunday, repeats expanded with `occurrences`, sorted by start; `later` = rest of Cape Town's window (repeats by their next occurrence after Sunday). All dates use the SAST helpers in `dates.ts`.
- `App.tsx`: new first tab 'This week' (sections 'This week' and 'Later in Cape Town'); the three old tabs stay. First visit (or an invalid saved tab) opens it; a saved tab wins.
- `src/lib/site.ts`: `SITE_NAME` and `TAGLINE`, used in the header, document title and error page. Header meta line, About page, README, `index.html` description and og:description say 'Tech and science events in Cape Town for students'. Footer and About invite Cape Town organisers to submit.
- `src/stage22.test.tsx` (range on Monday/Saturday/Sunday, SAST day boundary, weekly repeat, first visit, saved tab, SITE_NAME).

Assertion changes:
- `src/App.test.tsx` 'first visit opens Online in SA, then falls back...' is now 'first visit opens This week, even when it is empty' (the deliberate behaviour change); 'ignores corrupt stored preferences' expects This week pressed; 'shows sections...' header assertion is the new tagline (and pins tab 'sa').
- Only setup changed (pin the old tab via localStorage, same assertions): `src/regression.test.tsx` K11 (near), `src/lib/window.test.ts` January 2027 test (sa), two tests in `src/stage21.test.tsx` (sa).
- `regression2.test.tsx`: untouched.

Notes: `SITE_NAME` stays 'Hackathon Hub South Africa' because existing tests assert that title and the About heading 'About Hackathon Hub'; the owner may rename it in one line. The week view's Cape Town and 50 km are fixed (not the saved city). Not eyeballed in a browser.

## 2026-12-03 - Stage 23: quick add and the weekly WhatsApp message

Built:
- `npm run add [url]` (`scripts/add/`): with a URL it fetches the page (20 s timeout, existing `get`) and prefills from the first JSON-LD Event via `jsonLdEvents`/`toEvent` (relevance check skipped; if `toEvent` rejects it, e.g. outside SA, the raw name/dates/venue/organiser are used), else from og:title / og:site_name. It then asks title, organiser, kind, mode, city, venue, start, end, url, price, audience, repeat_day, repeat_time, repeat_until; Enter keeps the default, `-` clears. Defaults: Cape Town / Western Cape / ZA, meetup, in-person, university, free. Validation and saving reuse `acceptEvent` and `saveEvents` (verified, atomic, lossless); on a bad field it offers to fix and retry. Pure core: `addEvent` in `scripts/add/prefill.ts`.
- `npm run week [YYYY-MM-DD]` (`scripts/week/`): `weekMessage` uses `weekView` (repeats via `occurrences`), groups by SAST day, caps at 4000 chars with '+ N more not shown', ends with 'More events: <url>' only if VITE_SITE_URL is https. Prints and writes `data/week.txt` (git-ignored). The header starts at the given day (Monday on a Monday).
- README: both commands and the weekly routine. Tests: `tests/stage23.test.ts` (prefill from JSON-LD and og-only fixtures, add flow, week message), fixtures `tests/fixtures/add-*.html`.

Tests: 296 pass (`npm test`), `npm run build` passes.

Assertion changes: none.

Shortcuts: `npm run add` does not ask country, province, registration_closes, prize or notes (use `npm run review` or edit the JSON for those); only the first JSON-LD Event on a page is used; the network fetch is not unit-tested; the week message does not filter by audience; `npm run week` reads VITE_SITE_URL from the shell environment only (not a .env file). Not run against a live page.

## 2026-12-05 - Stage 24: review fixes, data and logic

Built:
- (a) `acceptEvent`: a repeating event counts as ended only when `repeats.until` is before today.
- (b) `prefillFromHtml`: a non-SA JSON-LD event sets city/province/country to '' (buildEvent turns '' into null); an SA event copies its country (online gives ''). The Draft type is string-only, so '' stands for null.
- (c) `occurrences`: no `registration_closes` copied (set null); an occurrence that began before today and still runs is included (steps back by the event's day span). `validateEvent` rejects `repeats` when `timezone` is not 'Africa/Johannesburg'.
- (d) `"repeats": null` is treated as absent.
- (e) `MONTHS` and `shortDate` in `src/lib/dates.ts`, used by `view.ts` and `scripts/week/message.ts` ('14 Sep 2026', 'Mon 14 - Sun 20 Sep').
- (f) Wording: share text 'More Cape Town tech & science events:', 'Submit an event' (nav, h1, Root title, About link), issue title 'Event submission:'. `SITE_NAME` unchanged.
- Tests: `tests/stage24.test.ts`. 312 pass; `npm run build` passes.

Assertion changes:
- `src/stage21.test.tsx` repeats validation: `null` removed from the bad-repeats list (d, null is now absent).
- `src/regression2.test.tsx`: 'Submit a hackathon' -> 'Submit an event' in three assertions (heading, document title, queryByRole); intent unchanged (f). K3a/K3b/K3c untouched.
- `src/stage19.test.tsx`: share text second line (f). `src/submit.test.tsx`: mailto subject 'Event%20submission' and the About link name 'Submit an event' (f).

Shortcuts: an overnight occurrence stays in the list for the whole day after it started (day-based, not time-based). Not eyeballed in a browser.

## 2026-12-05 - Stage 25: review fixes, UI, accessibility and link previews

Built:
- (a)/(b) `src/App.tsx`: the week view is split into 'This week' (starts today..Sunday), 'Still running' (started before today, sorted by end date; shown only when non-empty) and 'Later in Cape Town', each with its own count. The 'This week (N)' tab count is the This week section only. `day` exported from `src/lib/week.ts`.
- (c) Empty This week / Later sections: 'No Cape Town events listed yet.' plus 'Know one? Submit it' (`#/submit`). On the week tab the sections show even when nothing is listed (unless filters hide everything).
- (d) Share, calendar and View event links lose `aria-label`; visible text plus `<span class="sr-only">: <title> (opens in a new tab)</span>`; `.sr-only` added to `src/App.css`. The arrow on View event is aria-hidden.
- (e) Events page `document.title` is '<SITE_NAME>: <TAGLINE>'. `vite.og.ts` now injects `<title>`, og:site_name, og:title, og:description and twitter:card from `src/lib/site.ts`; those literals are gone from `index.html` (its `<title>` is empty until build/dev transform).
- (f) `ogTags(siteUrl, hasImage = true)` omits og:image and its width/height without `public/og.png`; twitter:card is summary_large_image only with og:image, else summary.
- (g) `Root.tsx` tracks only '#/', '#/submit', '#/about' (anything else counts as '#/'); `track.ts` pending queue capped at 20.
- Tests: `src/stage25.test.tsx`. 319 pass; `npm run build` passes, dist title is correct, no '%VITE_'.

Assertion changes (intent kept):
- `src/App.test.tsx`: View event link name regex `/view event running hack/i` -> `/^view event.*running hack/i` (new accessible name, d).
- `src/stage19.test.tsx`: share link names -> 'Share on WhatsApp: <title> (opens in a new tab)' (d).
- `src/stage20.test.tsx`: calendar link name 'Remind me to register' -> `/^Remind me to register/` (d).
- `src/stage22.test.tsx`, `src/regression2.test.tsx`: events page document.title is now '<SITE_NAME>: <TAGLINE>' (e). K3a/K3b/K3c and regression/regression3 untouched.

Shortcuts: the og.png-present case was tested through `ogPlugin(url, bool)`, not a real build without the file; not eyeballed in a browser. The week-tab 'Nothing in this mode.' status still shows when the whole week tab is empty.

## 2026-12-05 - Stage 26: scrapers find Cape Town tech and science events

Built:
- `scripts/scrape/jsonld.ts`: relevance = hackathon rule or tech/science word list in title or description, unless the title hits the lifestyle blocklist; `kindOf` (hackathon, competition, workshop, conference, expo, talk, open-day, else meetup); `priceOf` (free, R280, R100-R250); organiser = first non-Person organizer else source name; audience ['university', 'professional']; empty endDate means end = start (already worked). New `scoped` option so online events from a Cape Town-scoped search get country ZA. New `meetup` source (added to `SCRAPER_SOURCES` and `index.ts`). Luma now searches only luma.com/capetown.
- Fixtures: `tests/fixtures/meetup-find.html` (live JSON-LD only; one event with a person's handle in the title removed), `tests/fixtures/luma-person.html` (Person organizer, ZAR offer, two lifestyle events). Tests: `tests/stage26.test.ts`. 335 pass; `npm run build` passes.

Live `npm run scrape` (5 Dec 2026), fetched / kept: devpost 163/92, luma 6/0, meetup 1/10, eventbrite 5/0, mlh 1/0, zindi 10/9, dev.events 1/1, sites 3/0. Sources returning 0 kept: luma, eventbrite, mlh, sites. After merge: 134 events, 3 in-person Cape Town (2 meetup, 1 eventbrite-sourced seed). Meetup's 9 online events are mostly Johannesburg groups; they get country ZA.

Assertion changes: none (regression, regression2, regression3, K3a/K3b/K3c untouched).

Shortcuts: the TECH word list matches descriptions too, so a vague description ("data", "code") can let a non-tech event through; Meetup online events are not limited to Cape Town groups; luma pages with no Cape Town tech events give 0.

Follow-up fixes: the first live scrape wrote events without `audience`, which broke the stage 21 migration test (every event needs an audience). `scripts/scrape/index.ts` now defaults scraped events to ['university', 'professional'] and the data was rescraped (same per-source counts as above). The Luma fixture `luma-event.html` had a Person organiser with a real-looking name; it is now 'Placeholder Host'.

## 2026-12-06 - Stage 27: This week on weekends

Built: `weekEnd` in `src/lib/week.ts` now ends Monday to Friday on the coming Sunday, and Saturday and Sunday on the Sunday of the following week. The site and `npm run week` both use it, so a Sunday message covers 'Sun 6 - Sun 13 Dec'. New tests: `weekEnd` on Fri, Sat, Sun, Mon; Cape Town event on Tue 8 Dec is This week (not Later) on Sun 6 Dec; the week message for 2026-12-06 lists a 10 Dec event with the new header.

Assertion changes (deliberate, same intent):
- `src/stage22.test.tsx` 'ends on the coming Sunday': Saturday 2026-12-05 and Sunday 2026-12-06 now expect 2026-12-13 (were 2026-12-06).
- `src/stage22.test.tsx` 'puts events on the right side of Sunday': today changed from Saturday 2026-12-05 to Thursday 2026-12-03, since Saturday's week now includes 7 Dec; the in/out/past expectations are unchanged.
- `tests/stage23.test.ts` 'shows a single day in the header on a Sunday' became 'on a Sunday the header covers the coming week': 2026-12-13 now gives '(Sun 13 - Sun 20 Dec)' (was '(Sun 13 Dec)').

Regression tests and K3a/K3b/K3c untouched. The `today === sun` branch in `weekMessage` is now unreachable and left in place.
