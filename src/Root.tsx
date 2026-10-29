import { useEffect, useState } from 'react';
import App from './App';
import { lastUpdated } from './lib/events';
import { About, Submit } from './pages';

const updated = lastUpdated();

const PAGES = { '#/submit': Submit, '#/about': About };

/** Hash-routed shell (works on any static host): events, submit, about. */
export default function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const Page = (PAGES as Record<string, typeof Submit | undefined>)[hash];
  const title = Page === Submit ? 'Submit a hackathon' : Page === About ? 'About' : '';
  useEffect(() => {
    document.title = title ? `${title} | Hackathon Hub South Africa` : 'Hackathon Hub South Africa';
  }, [title]);
  // A "#main" link would clash with the hash router, so the skip link moves focus by script.
  const skip = (e: { preventDefault(): void }) => {
    e.preventDefault();
    const m = document.querySelector('main');
    m?.setAttribute('tabindex', '-1');
    m?.focus();
  };
  return (
    <>
      <a href="#/" className="skip" onClick={skip}>Skip to content</a>
      <nav className="nav" aria-label="Site">
        <a href="#/" aria-current={Page ? undefined : 'page'}>Events</a>
        <a href="#/submit" aria-current={Page === Submit ? 'page' : undefined}>Submit a hackathon</a>
        <a href="#/about" aria-current={Page === About ? 'page' : undefined}>About</a>
      </nav>
      {Page ? <Page /> : <App />}
      <footer className="footer">
        <p>
          Sources: Devpost, MLH, Zindi, dev.events, Eventbrite, Luma, organiser and university pages, and submissions
          from organisers. Always check the organiser's page before you enter.
        </p>
        {updated && <p>Data last updated {updated}.</p>}
      </footer>
    </>
  );
}
