import type { Plugin } from 'vite';

/** Tags that need the deployed URL. Empty unless siteUrl is https, so no literal placeholder or half-set tag is ever emitted. */
export function ogTags(siteUrl: string): string {
  const base = siteUrl.trim().replace(/\/+$/, '');
  if (!/^https:\/\/[^\s/]+/.test(base)) return '';
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return [
    `<meta property="og:url" content="${esc(base)}/" />`,
    `<meta property="og:image" content="${esc(base)}/og.png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
  ]
    .map((t) => `    ${t}\n`)
    .join('');
}

/** Injects og:url and og:image into index.html; warns at build time when they cannot be set. */
export const ogPlugin = (siteUrl: string, ogImageExists: boolean): Plugin => ({
  name: 'og-tags',
  buildStart() {
    if (!ogTags(siteUrl)) this.warn('VITE_SITE_URL is unset or not https: link previews will have no og:url or og:image.');
    if (!ogImageExists) this.warn('public/og.png is missing: link previews will have no image until you add a 1200x630 og.png.');
  },
  transformIndexHtml: (html) => html.replace('</head>', `${ogTags(siteUrl)}  </head>`),
});
