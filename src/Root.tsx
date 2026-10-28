import { useEffect, useState } from 'react';
import App from './App';
import { About, Submit } from './pages';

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
  return (
    <>
      <nav className="nav" aria-label="Site">
        <a href="#/" aria-current={Page ? undefined : 'page'}>Events</a>
        <a href="#/submit" aria-current={Page === Submit ? 'page' : undefined}>Submit a hackathon</a>
        <a href="#/about" aria-current={Page === About ? 'page' : undefined}>About</a>
      </nav>
      {Page ? <Page /> : <App />}
    </>
  );
}
