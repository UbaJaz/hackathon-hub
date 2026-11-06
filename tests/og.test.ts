import { describe, expect, it } from 'vitest';
import { ogPlugin } from '../vite.og';

const HTML = '<html><head>\n<title>x</title>\n</head><body></body></html>';
const run = (url: string) => (ogPlugin(url, true).transformIndexHtml as (h: string) => string)(HTML);

describe('og plugin', () => {
  it('adds url and image tags for an https site', () => {
    const out = run('https://hub.example.co.za/');
    expect(out).toContain('<meta property="og:url" content="https://hub.example.co.za/" />');
    expect(out).toContain('content="https://hub.example.co.za/og.png"');
    expect(out).toContain('og:image:width" content="1200"');
    expect(out).toContain('og:image:height" content="630"');
  });

  it.each(['', 'http://hub.example.com', 'hub.example.com', '%VITE_SITE_URL%'])('omits url and image tags for %j', (url) => {
    const out = run(url);
    expect(out).not.toContain('og:url');
    expect(out).not.toContain('og:image');
  });

  it('never leaves a placeholder', () => {
    for (const url of ['', 'https://a.example', 'http://a.example']) expect(run(url)).not.toContain('%VITE_');
  });

  it('escapes quotes in the url', () => {
    expect(run('https://a.example/"><script>')).not.toContain('"><script>');
  });
});
