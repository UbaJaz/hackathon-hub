# Hackathon Hub (South Africa)

Owner: Jaswin (with Ubayd). Written 26 Oct 2026.

## Problem
South African students rarely hear about hackathons and AI/CS/engineering competitions until after they've ended, usually from someone's LinkedIn or social post. The US and Europe have plenty of listing sites; South Africa has nothing comparable.

## MVP
A website listing hackathons and AI/CS/engineering competitions running from now until 31 Dec 2026, South African ones first, with three modes:
1. **Near me** - in-person events in the user's province, or within a chosen number of km of their city.
2. **Online in South Africa** - online events run by or for South Africans.
3. **Online worldwide, SA-friendly** - international online events whose live parts fall at reasonable hours in South Africa (SAST, UTC+2). For example, 11pm somewhere else that is 10am in SA is fine.

## Data
- A hand-researched starting list is in `data/seed/events.json` (some entries are marked unverified or with estimated dates; show that on the site).
- Scrapers for public sources that allow it: Devpost, Luma, Eventbrite, MLH, Zindi, dev.events, plus a configurable list of SA company and university event pages.
- A LinkedIn scraper the owner runs by hand with their own logged-in browser profile. Slow and rate-limited, and its results go into a review queue, never straight onto the site.
- No other social media scraping.
- A "submit a hackathon" option so organisers can add events.

## Later (not in the MVP)
Organisers post directly (e.g. Apart Research), community features, non-STEM competitions, hosting our own hackathons.
