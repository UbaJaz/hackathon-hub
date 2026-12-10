import { Component, useMemo, useState, type ReactNode } from 'react';
import EventCard from './components/EventCard';
import { KINDS, loadEvents, todayInSA, type Event } from './lib/events';
import { CITIES, PROVINCES } from './lib/places';
import { nearMe, onlineSouthAfrica, onlineWorldwide } from './lib/modes';
import { toMs } from './lib/dates';
import { nextOccurrence } from './lib/repeats';
import { day, weekView } from './lib/week';
import { SITE_NAME, TAGLINE } from './lib/site';
import { NO_FILTERS, allTags, filterEvents, splitSections, windowEnd } from './lib/view';
import './App.css';

function Section({ title, events, today, cape }: { title: string; events: Event[]; today: string; cape?: boolean }) {
  return (
    <section>
      <h2>
        {title} <span className="count">({events.length})</span>
      </h2>
      {events.length ? (
        <ul className="grid">
          {events.map((e) => (
            <EventCard key={e.id} event={e} today={today} />
          ))}
        </ul>
      ) : (
        <p className="empty">
          {cape ? (
            <>
              No Cape Town events listed yet. <a href="#/submit">Know one? Submit it</a>
            </>
          ) : (
            'Nothing here.'
          )}
        </p>
      )}
    </section>
  );
}

const EVENTS = loadEvents();

type Tab = 'week' | 'near' | 'sa' | 'world';
const TABS: { id: Tab; label: string }[] = [
  { id: 'week', label: 'This week' },
  { id: 'near', label: 'Near me' },
  { id: 'sa', label: 'Online in SA' },
  { id: 'world', label: 'Online worldwide' },
];
const STORAGE_KEY = 'hackathon-hub:mode';
const RADIUS_MAX = 1500;
const DEFAULT_PREFS = { tab: 'week' as Tab, province: '', city: '', radiusKm: 100 };
type Prefs = typeof DEFAULT_PREFS;

/** `tab` is undefined when nothing valid was saved (first visit). */
function loadPrefs(): Omit<Prefs, 'tab'> & { tab?: Tab } {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    const radius = Number(p.radiusKm);
    const province = PROVINCES.includes(p.province) ? p.province : '';
    const city = CITIES.find((c) => c.name === p.city);
    return {
      tab: TABS.some((t) => t.id === p.tab) ? p.tab : undefined,
      province,
      // an empty province means any province; a set one must contain the city
      city: city && (!province || city.province === province) ? city.name : '',
      radiusKm: radius >= 10 && radius <= RADIUS_MAX ? radius : DEFAULT_PREFS.radiusKm,
    };
  } catch {
    return { ...DEFAULT_PREFS, tab: undefined };
  }
}

function forTab(events: Event[], tab: Tab, p: Prefs): Event[] {
  if (tab === 'week') return [];
  if (tab === 'near') return nearMe(events, { province: p.province || undefined, city: p.city || undefined, radiusKm: p.radiusKm });
  if (tab === 'sa') return onlineSouthAfrica(events);
  return onlineWorldwide(events);
}

/** Repeating events show once, as their next occurrence in the window; the rest are split into now and upcoming. */
function arrange(events: Event[], today: string) {
  const once = splitSections(events.filter((e) => !e.repeats), today);
  const end = windowEnd(today);
  const repeating = events.flatMap((e) => (e.repeats ? (nextOccurrence(e, today, end) ?? []) : []));
  return { ...once, repeating: repeating.sort((a, b) => a.start.localeCompare(b.start)) };
}

const size = (events: Event[], today: string) => {
  const s = arrange(events, today);
  return s.now.length + s.upcoming.length + s.repeating.length;
};

/** Splits the week into events starting today..Sunday and ones already under way, which are sorted by end date. */
function split(w: ReturnType<typeof weekView>, today: string) {
  const started = (e: Event) => day(e.start, e, false) < today;
  const ends = (e: Event) => toMs(e.end, e.timezone, true);
  return { week: w.week.filter((e) => !started(e)), running: w.week.filter(started).sort((a, b) => ends(a) - ends(b)), later: w.later };
}

const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace('-', ' ');

/** First visit opens This week (Cape Town); a saved choice wins. */
const initialPrefs = (): Prefs => ({ ...loadPrefs(), tab: loadPrefs().tab ?? DEFAULT_PREFS.tab });

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main>
        <h1>{SITE_NAME}</h1>
        <p className="empty" role="alert">
          Something went wrong loading events. Please reload the page.
        </p>
      </main>
    );
  }
}

export default function App(props: { events?: Event[]; today?: string }) {
  return (
    <ErrorBoundary>
      <Hub {...props} />
    </ErrorBoundary>
  );
}

function Hub({ events = EVENTS, today = todayInSA() }: { events?: Event[]; today?: string }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [prefs, setPrefs] = useState(initialPrefs);
  const tags = useMemo(() => allTags(events), [events]);
  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked: the choice just isn't remembered */
    }
  };
  const searched = filterEvents(events, filters);
  const wk = split(weekView(searched, today), today);
  const counts = Object.fromEntries(
    TABS.map((t) => [t.id, t.id === 'week' ? wk.week.length : size(forTab(searched, t.id, prefs), today)]),
  ) as Record<Tab, number>;
  const { now, upcoming, repeating } = arrange(forTab(searched, prefs.tab, prefs), today);
  const total = prefs.tab === 'week' ? wk.week.length + wk.running.length + wk.later.length : counts[prefs.tab];
  const filtered =
    filters.query.trim() !== '' || filters.kind !== '' || filters.tag !== '' || filters.audience !== NO_FILTERS.audience || !!filters.freeOnly;
  const all = weekView(events, today); // unfiltered, only used for emptiness
  const tabEmpty = prefs.tab === 'week' ? all.week.length + all.later.length === 0 : size(forTab(events, prefs.tab, prefs), today) === 0; // empty even without the filters
  const set = (k: 'query' | 'tag' | 'kind' | 'audience') => (ev: { target: { value: string } }) =>
    setFilters({ ...filters, [k]: ev.target.value });
  const cities = CITIES.filter((c) => !prefs.province || c.province === prefs.province);
  const others = TABS.filter((t) => t.id !== prefs.tab && counts[t.id] > 0);

  return (
    <main>
      <header className="hero">
        <h1>{SITE_NAME}</h1>
        <p className="lead">{TAGLINE}. Times in SAST.</p>
        <p className="lead small">
          Hackathons, competitions, meetups, talks and workshops in one place, so you stop finding out the week after.
        </p>
      </header>
      <div className="tabs" role="group" aria-label="Mode">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={prefs.tab === t.id} onClick={() => update({ tab: t.id })}>
            {t.label} ({counts[t.id]})
          </button>
        ))}
      </div>
      {prefs.tab === 'near' && (
        <div className="filters near">
          <label>
            Province
            <select
              value={prefs.province}
              onChange={(e) => {
                const province = e.target.value;
                const keep = CITIES.find((c) => c.name === prefs.city)?.province === province;
                update({ province, city: keep ? prefs.city : '' });
              }}
            >
              <option value="">All provinces</option>
              {PROVINCES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            City
            <select value={prefs.city} onChange={(e) => update({ city: e.target.value })}>
              <option value="">Any city</option>
              {cities.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </label>
          <label>
            Radius: {prefs.radiusKm} km
            <input
              type="range"
              min={10}
              max={RADIUS_MAX}
              step={10}
              value={prefs.radiusKm}
              disabled={!prefs.city}
              onChange={(e) => update({ radiusKm: Number(e.target.value) })}
            />
          </label>
        </div>
      )}
      <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <label>
          Search
          <input type="search" value={filters.query} onChange={set('query')} placeholder="Title, organiser, city…" />
        </label>
        <label>
          Kind
          <select value={filters.kind} onChange={set('kind')}>
            <option value="">All kinds</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {label(k)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Audience
          <select value={filters.audience ?? ''} onChange={set('audience')}>
            <option value="university">University</option>
            <option value="high-school">High school</option>
            <option value="professional">Professional</option>
            <option value="">All</option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={!!filters.freeOnly}
            onChange={(e) => setFilters({ ...filters, freeOnly: e.target.checked })}
          />
          Free only
        </label>
        <label>
          Tag
          <select value={filters.tag} onChange={set('tag')}>
            <option value="">All tags</option>
            {tags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </form>
      {prefs.tab === 'world' && (
        <p className="meta">Events without listed times are included because their hours are unknown.</p>
      )}
      <p className={total === 0 ? 'empty' : undefined} role="status">
        {total === 0 && filtered && !tabEmpty ? (
          <>
            No events match your search.{' '}
            <button type="button" className="link" onClick={() => setFilters(NO_FILTERS)}>
              Clear filters
            </button>
          </>
        ) : (
          total === 0 && (
            <>
              Nothing in this mode.
              {others.length > 0 && ' Try '}
              {others.map((t, i) => (
                <span key={t.id}>
                  {i > 0 && ' or '}
                  <button type="button" className="link" onClick={() => update({ tab: t.id })}>
                    {t.label} ({counts[t.id]})
                  </button>
                </span>
              ))}
            </>
          )
        )}
      </p>
      {(total > 0 || (prefs.tab === 'week' && !filtered)) && (
        <>
          {prefs.tab === 'week' ? (
            <>
              <Section title="This week" events={wk.week} today={today} cape />
              {wk.running.length > 0 && <Section title="Still running" events={wk.running} today={today} />}
              <Section title="Later in Cape Town" events={wk.later} today={today} cape />
            </>
          ) : (
            <>
              <Section title="Happening now" events={now} today={today} />
              <Section title="Upcoming" events={upcoming} today={today} />
              {repeating.length > 0 && <Section title="Repeating events" events={repeating} today={today} />}
            </>
          )}
        </>
      )}
    </main>
  );
}
