/**
 * Draws the social image and the icons from the site itself, so that they
 * follow its typefaces, colours and wording. Run it after a change to the
 * opening view or to favicon.svg:
 *
 *   npm run build && node e2e/make-images.ts
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { startServer } from '../scripts/serve.ts';

const root = resolve(import.meta.dirname, '..');
const publicFile = (name: string): string => resolve(root, 'public', name);

/** Only the wordmark, the strapline and the example, in the proportions that link previews use. */
const CARD = `
  nav, .theme-switch, .tool, .looks-for, .site-foot, .opening-words p, .skip { display: none !important; }
  .site-head { padding: 52px 72px 0; max-width: none; }
  .wordmark { font-size: 38px; gap: 16px; }
  .wordmark svg { width: 46px; height: 46px; }
  main { padding: 0 72px; max-width: none; }
  .opening { display: block; padding: 52px 0 0; }
  .opening h1 { font-size: 74px; white-space: nowrap; }
  .opening-example { margin-top: 46px; }
  .opening-text { font-size: 44px; }
  .opening-label { font-size: 21px; }
  .opening-line + .opening-line { margin-top: 62px; }
  .opening-example figcaption { display: none; }
`;

const server = await startServer({ folder: resolve(root, 'dist') });
const browser = await chromium.launch(process.env['CI'] ? {} : { channel: 'chrome' });
try {
  const card = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    bypassCSP: true,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  await card.goto(server.url);
  await card.addStyleTag({ content: CARD });
  await card.evaluate(() => document.fonts.ready);
  await card.waitForTimeout(500);
  await card.screenshot({ path: publicFile('social.png') });

  const drawing = readFileSync(publicFile('favicon.svg'), 'utf8');
  const sizes: [name: string, size: number][] = [['favicon.png', 48], ['icon-180.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]];
  const icon = await browser.newPage();
  for (const [name, size] of sizes) {
    await icon.setViewportSize({ width: size, height: size });
    await icon.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${drawing}`);
    await icon.screenshot({ path: publicFile(name), omitBackground: true });
  }
} finally {
  await browser.close();
  await server.close();
}
