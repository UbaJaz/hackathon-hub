import type { Plugin } from 'vite';
import { SITE_NAME, TAGLINE } from './src/lib/site';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Tags that need the deployed URL. Empty unless siteUrl is https, so no literal placeholder or half-set tag is ever emitted. */
export function ogTags(siteUrl: string, hasImage = true): string {
  const base = siteUrl.trim().replace(/\/+$/, '');
  if (!/^https:\/\/[^\s/]+/.test(base)) return '';
  return [
    `<meta property="og:url" content="${esc(base)}/" />`,
    ...(hasImage
      ? [
          `<meta property="og:image" content="${esc(base)}/og.png" />`,
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
        ]
      : []),
  ]
    .map((t) => `    ${t}\n`)
    .join('');
}

/** Injects the title and og tags from src/lib/site.ts, plus og:url and og:image when they can be set; warns at build time when they cannot. */
export const ogPlugin = (siteUrl: string, ogImageExists: boolean): Plugin => ({
  name: 'og-tags',
  buildStart() {
    if (!ogTags(siteUrl)) this.warn('VITE_SITE_URL is unset or not https: link previews will have no og:url or og:image.');
    if (!ogImageExists) this.warn('public/og.png is missing: link previews will have no image until you add a 1200x630 og.png.');
  },
  transformIndexHtml(html) {
    const title = `${SITE_NAME}: ${TAGLINE}`;
    const url = ogTags(siteUrl, ogImageExists);
    const tags = [
      `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
      `<meta property="og:title" content="${esc(title)}" />`,
      `<meta property="og:description" content="${esc(`${TAGLINE}.`)}" />`,
      `<meta name="twitter:card" content="${ogImageExists && url.includes('og:image"') ? 'summary_large_image' : 'summary'}" />`,
    ]
      .map((t) => `    ${t}\n`)
      .join('');
    return html
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace('</head>', `${tags}${url}  </head>`);
  },
});
