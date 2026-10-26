import { useMemo, useState } from 'react';
import EventCard from './components/EventCard';
import { loadEvents, todayInSA, type Event } from './lib/events';
import { NO_FILTERS, allTags, filterEvents, splitSections } from './lib/view';
import './App.css';

function Section({ title, events }: { title: string; events: Event[] }) {
  return (
    <section>
      <h2>
        {title} <span className="count">({events.length})</span>
      </h2>
      {events.length ? (
        <ul className="grid">
          {events.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </ul>
      ) : (
        <p className="empty">Nothing here.</p>
      )}
    </section>
  );
}

const EVENTS = loadEvents();

export default function App({ events = EVENTS, today = todayInSA() }: { events?: Event[]; today?: string }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const tags = useMemo(() => allTags(events), [events]);
  const { now, upcoming } = splitSections(filterEvents(events, filters), today);
  const set = (k: keyof typeof filters) => (ev: { target: { value: string } }) =>
    setFilters({ ...filters, [k]: ev.target.value });

  return (
    <main>
      <h1>Hackathon Hub South Africa</h1>
      <p className="meta">Hackathons and competitions until 31 Dec 2026. Times in SAST.</p>
      <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <label>
          Search
          <input type="search" value={filters.query} onChange={set('query')} placeholder="Title, organiser, city…" />
        </label>
        <label>
          Kind
          <select value={filters.kind} onChange={set('kind')}>
            <option value="">All kinds</option>
            <option value="hackathon">Hackathon</option>
            <option value="competition">Competition</option>
          </select>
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
      <Section title="Happening now" events={now} />
      <Section title="Upcoming" events={upcoming} />
    </main>
  );
}
