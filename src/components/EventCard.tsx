import type { Event } from '../lib/events';
import { siteUrl, track } from '../lib/track';
import { formatRange, locationText } from '../lib/view';

export function shareUrl(e: Event): string {
  const site = siteUrl();
  const text = `${e.title} (${formatRange(e)}) ${e.url}` + (site ? `\nMore SA hackathons: ${site}` : '');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export default function EventCard({ event: e }: { event: Event }) {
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
      <p>{locationText(e)}</p>
      {e.prize && <p className="prize">Prize: {e.prize}</p>}
      <ul className="tags" aria-label="Tags">
        {e.tags.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      {/* noopener only: organisers should see the hub as the referrer */}
      <a
        href={e.url}
        target="_blank"
        rel="noopener"
        aria-label={`View event ${e.title}`}
        onClick={() => track(e.country === 'ZA' ? `click-za-${e.id}` : `click-${e.id}`, true)}
      >
        View event ↗
      </a>{' '}
      <a
        href={shareUrl(e)}
        target="_blank"
        rel="noopener"
        aria-label={`Share ${e.title} on WhatsApp`}
        onClick={() => track(`share-${e.id}`, true)}
      >
        Share on WhatsApp
      </a>
    </li>
  );
}
