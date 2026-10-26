---
status: approved
title: Hackathon Hub (South Africa)
stack: Vite + React + TypeScript / Vitest / Node scrapers (tsx, cheerio, playwright-core)
test_command: npm test
stages_per_day: 3
---

# Hackathon Hub (South Africa)

## Goal
A static website that lists hackathons and AI/CS/engineering competitions from now until 31 Dec 2026 for South African students, South African events first. It has three modes (near me, online in SA, online worldwide at SA-friendly hours) and is fed by a seed list, public-source scrapers and a hand-run LinkedIn scraper whose results go through a review queue. Must be finished and working by 29 Oct 2026 (12 stages, 3 per day).

## Scope
- In: React site built with Vite (static output, deployable to Vercel/Netlify/GitHub Pages); event schema and validation; seed data from `data/seed/events.json`; mode filters with distance and timezone logic; scrapers with saved test fixtures; a LinkedIn review queue; a submit-an-event link; a README covering setup, scraping and deploying.
- Out: user accounts, a backend or database, organiser dashboards, payments, other social media scraping, deploying or pushing (the owner does that).

## Rules for every stage
- Tests must run offline: scraper tests use saved fixture files in `tests/fixtures/`, never live network calls.
- Keep `npm test` (vitest run) and `npm run build` passing.
- Unverified or estimated-date events must show a visible "unverified" or "dates estimated" badge.
- Dates are stored as ISO strings. Show times in SAST (Africa/Johannesburg).

## Stages
- [x] Stage 1: Scaffold and data model - create a Vite React TypeScript app by hand (package.json with scripts dev/build/preview/test/scrape, vite.config.ts, tsconfig, index.html, src/main.tsx, src/App.tsx), add vitest; .gitignore for node_modules/dist; define the `Event` type and a `validateEvent`/`loadEvents` module in `src/lib/events.ts` that reads `data/events.json` (copy the seed's events into it, sorting by start date and dropping events ending before today); unit tests for validation, sorting and past-event filtering. App renders a plain list of event titles.
- [x] Stage 2: Event list UI - event cards (title, organiser, dates in SAST, mode, location, prize, tags, link out, unverified/estimated badges), sections "Happening now" and "Upcoming", "until 31 Dec 2026" window, search box and tag/kind filters; clean responsive CSS (mobile first, no UI framework); component tests with @testing-library/react.
- [x] Stage 3: Mode logic library - in `src/lib/modes.ts`: a table of the 9 provinces and ~40 SA cities/towns with coordinates (`src/lib/places.ts`); haversine distance; `nearMe(events, {province?, city?, radiusKm})`; `onlineSouthAfrica(events)` (mode online and country ZA); `saFriendly(event)` that returns true when an online event's live parts (or its timezone's working hours, if no times are given) overlap 08:00-22:00 SAST, and true for async submission-window events; thorough unit tests including the 11pm-elsewhere = 10am-SA example.
- [ ] Stage 5: Mode UI - three tabs (Near me / Online in SA / Online worldwide), province and city selects plus a km radius slider for Near me (remember the choice in localStorage), counts per tab, empty states that suggest the other modes; tests.
- [ ] Stage 6: Scraper framework and Devpost - `scripts/scrape/` with a `Source` interface (`fetch` returns raw items, `parse` returns Events), shared normalise and dedupe (by URL and similar title+date) and a merge into `data/events.json` that never overwrites hand-verified entries; `npm run scrape` runs all sources via tsx and prints a summary; Devpost source using its public JSON API (`https://devpost.com/api/hackathons?status[]=upcoming&status[]=open`), keeping online events and in-person ones in Africa; tests with a saved JSON fixture.
- [ ] Stage 7: Luma and Eventbrite sources - parse public event pages and search pages via JSON-LD `Event` blocks (cheerio), for queries like hackathon in South Africa / Johannesburg / Cape Town / Durban / Pretoria; map venues to province and city using places.ts; tests with fixture HTML written in the real JSON-LD shape.
- [ ] Stage 8: More sources - MLH season page, Zindi (zindi.world), dev.events (Africa), and a generic JSON-LD source driven by `data/sources.json`, which lists SA company and university event page URLs (FNB App of the Year, Geekulcha, EDHE, Wits/UCT/UP/SU/UKZN innovation pages, ITWeb). One failing source must not stop the others; tests with fixtures.
- [ ] Stage 9: LinkedIn review queue - `scripts/linkedin/` using playwright-core with `channel: 'chrome'` and a dedicated persistent profile folder (`.linkedin-profile/`, git-ignored) where the owner signs in once. The scraper runs only by hand (`npm run scrape:linkedin`), runs a few content searches (e.g. "hackathon South Africa", "hackathon Johannesburg"), scrolls slowly with random 3-8 s pauses, takes at most 50 posts per run, and extracts post text, author, link and date. A pure `extractCandidate(text)` function finds event names, dates and SA places. Candidates are written to `data/review/linkedin.json`, never to events.json. Tests cover `extractCandidate` only, with fixture post texts (the browser part isn't tested).
- [ ] Stage 10: Review and submit flow - `npm run review` CLI that lists queued candidates (LinkedIn and submissions) and lets the owner accept (convert to Event, marked verified) or reject them; a "Submit a hackathon" page/modal that builds a prefilled email (mailto) or GitHub-issue link from a form, with the details the event schema needs; an About page explaining the mission (SA students hear about hackathons too late) and inviting organisers to list events; tests.
- [ ] Stage 11: Polish - page title/meta/Open Graph tags, favicon, accessible colours and keyboard navigation, loading/empty/error states, a "last updated" date from events.json, a footer crediting sources; check the build output works from `npm run preview`; tests still pass.
- [ ] Stage 12: Finish and hand over - full test and build pass; README with what it is, setup, `npm run dev`, scraping (public sources, LinkedIn by hand with ToS/ban risk warning), reviewing, adding events by hand, deploying to Vercel (free) and a short roadmap; NOTES.md handover listing which seed events are unverified so the owner can check them.
