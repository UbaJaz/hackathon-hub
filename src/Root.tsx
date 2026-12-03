import { useEffect, useRef, useState } from 'react';
import App from './App';
import { creditedSources, lastUpdated } from './lib/events';
import { SITE_NAME } from './lib/site';
import { track } from './lib/track';
import { About, Submit } from './pages';

const updated = lastUpdated();
const credits = creditedSources();

const PAGES = { '#/submit': Submit, '#/about': About };

/** Hash-routed shell (works on any static host): events, submit, about. */
export default function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // The only place page views are counted: on load and on each hash change.
  useEffect(() => {
    track(`/${hash || '#/'}`);
  }, [hash]);
  const Page = (PAGES as Record<string, typeof Submit | undefined>)[hash];
  const title = Page === Submit ? 'Submit a hackathon' : Page === About ? 'About' : '';
  useEffect(() => {
    document.title = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
  }, [title]);
  // On a route change, move focus to the new page's h1 so keyboard and screen-reader users land on it.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const h1 = document.querySelector('h1');
    h1?.setAttribute('tabindex', '-1');
    h1?.focus();
  }, [hash]);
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
          Run a tech or science event in Cape Town? <a href="#/submit">Submit it</a> and we will check and list it.
        </p>
        <p>Sources: {credits.join(', ')} and organiser submissions. Always check the organiser's page before you enter.</p>
        {updated && <p>Data last updated {updated}.</p>}
      </footer>
    </>
  );
}
