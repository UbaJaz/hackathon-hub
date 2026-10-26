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
