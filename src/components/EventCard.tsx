import type { Event } from '../lib/events';
import { formatRange } from '../lib/view';

const place = (e: Event) => [e.venue, e.city, e.province].filter(Boolean).join(', ');

export default function EventCard({ event: e }: { event: Event }) {
  const where = place(e);
  return (
    <li className="card">
      <div className="badges">
        <span className="badge kind">{e.kind}</span>
        <span className="badge mode">{e.mode}</span>
        {!e.verified && <span className="badge warn">unverified</span>}
        {e.dates_estimated && <span className="badge warn">dates estimated</span>}
      </div>
      <h3>{e.title}</h3>
      <p className="meta">{e.organiser}</p>
      <p>{formatRange(e)}</p>
      {where && <p>{where}</p>}
      {e.prize && <p className="prize">Prize: {e.prize}</p>}
      <ul className="tags" aria-label="Tags">
        {e.tags.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <a href={e.url} target="_blank" rel="noopener noreferrer" aria-label={`View event ${e.title}`}>
        View event ↗
      </a>
    </li>
  );
}
