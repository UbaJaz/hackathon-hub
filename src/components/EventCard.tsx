import { googleCalendarUrl } from '../lib/calendar';
import { addDays } from '../lib/dates';
import type { Event } from '../lib/events';
import { siteUrl, track } from '../lib/track';
import { WEEKDAYS } from '../lib/events';
import { audienceOf, formatDate, formatRange, locationText, priceLabel } from '../lib/view';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** 'Every Wednesday 18:00' */
export const repeatText = (r: NonNullable<Event['repeats']>) => `Every ${DAY_NAMES[WEEKDAYS.indexOf(r.day)]}${r.time ? ` ${r.time}` : ''}`;

export function shareUrl(e: Event): string {
  const site = siteUrl();
  const text = `${e.title} (${formatRange(e)}) ${e.url}` + (site ? `\nMore Cape Town tech & science events: ${site}` : '');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** 'closing' from today to 7 days ahead inclusive, 'closed' when the date has passed (the event is still on). */
function registrationState(rc: string | null | undefined, today: string): 'closing' | 'closed' | null {
  if (!rc) return null;
  if (rc < today) return 'closed';
  return rc <= addDays(today, 7) ? 'closing' : null;
}

export default function EventCard({ event: e, today }: { event: Event; today: string }) {
  const reg = registrationState(e.registration_closes, today);
  const cal = googleCalendarUrl(e, today);
  return (
    <li className="card">
      <div className="badges">
        <span className="badge kind">{e.kind}</span>
        <span className="badge mode">{e.mode}</span>
        {priceLabel(e) && <span className="badge price">{priceLabel(e)}</span>}
        {!e.verified && <span className="badge warn">unverified</span>}
        {e.dates_estimated && <span className="badge warn">dates estimated</span>}
        {reg === 'closing' && <span className="badge warn">Closing soon</span>}
        {reg === 'closed' && <span className="badge warn">Registration closed</span>}
      </div>
      <h3>{e.title}</h3>
      <p className="meta">{e.organiser}</p>
      {e.repeats && <p className="repeat">{repeatText(e.repeats)}</p>}
      <p className="when">{formatRange(e)}</p>
      {e.registration_closes && <p>Registration closes {formatDate(e.registration_closes)}</p>}
      <p>{locationText(e)}</p>
      {e.prize && <p className="prize">Prize: {e.prize}</p>}
      <ul className="tags" aria-label="Tags">
        {e.tags.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <ul className="tags" aria-label="Audience tags">
        {audienceOf(e).map((a) => (
          <li key={a}>{a.replace('-', ' ')}</li>
        ))}
      </ul>
      <div className="actions">
      {/* noopener only: organisers should see the hub as the referrer */}
      <a
        className="go"
        href={e.url}
        target="_blank"
        rel="noopener"
        onClick={() => track(e.country === 'ZA' ? `click-za-${e.id}` : `click-${e.id}`, true)}
      >
        View event
        <span className="sr-only">: {e.title} (opens in a new tab)</span> <span aria-hidden="true">↗</span>
      </a>{' '}
      <a
        href={shareUrl(e)}
        target="_blank"
        rel="noopener"
        onClick={() => track(`share-${e.id}`, true)}
      >
        Share on WhatsApp
        <span className="sr-only">: {e.title} (opens in a new tab)</span>
      </a>{' '}
      <a href={cal.href} target="_blank" rel="noopener">
        {cal.label}
        <span className="sr-only">: {e.title} (opens in a new tab)</span>
      </a>
      </div>
    </li>
  );
}
