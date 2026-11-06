declare global {
  interface Window {
    goatcounter?: { no_onload?: boolean; count?: (o: { path: string; event?: boolean }) => void };
  }
}

// Literal import.meta.env reads, done lazily so tests can stub them.
export const GOATCOUNTER_RE = /^https:\/\/[a-z0-9-]+\.goatcounter\.com$/;
export const goatcounterUrl = (): string => {
  const u: string = import.meta.env.VITE_GOATCOUNTER_URL ?? '';
  return GOATCOUNTER_RE.test(u) ? u : '';
};

/** The public site URL (https only, no trailing slash), or '' when unset. */
export const siteUrl = () => {
  const u = ((import.meta.env.VITE_SITE_URL as string | undefined) ?? '').trim().replace(/\/+$/, '');
  return /^https:\/\/[^\s/]+/.test(u) ? u : '';
};

/** Count a page view or click with GoatCounter. Never throws; does nothing when GoatCounter is absent. */
export function track(path: string, event = false): void {
  try {
    window.goatcounter?.count?.({ path, event });
  } catch {
    // analytics must never break the page
  }
}

/** Sets no_onload, then loads GoatCounter only when VITE_GOATCOUNTER_URL is a valid goatcounter.com URL. */
export function loadGoatCounter(): void {
  window.goatcounter = { no_onload: true };
  const url = goatcounterUrl();
  if (!url) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `${url}/count`;
  document.head.appendChild(s);
}
