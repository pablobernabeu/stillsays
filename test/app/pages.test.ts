import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

const folder = new URL('../../public/', import.meta.url);
const pages = readdirSync(folder).filter((name) => name.endsWith('.html'));
const read = (name: string): string => readFileSync(new URL(name, folder), 'utf8');
const policyOf = (html: string): string | undefined => /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1];

describe('every page', () => {
  test('there are four', () => {
    assert.deepEqual(pages.sort(), ['404.html', 'about.html', 'evidence.html', 'index.html']);
  });

  for (const name of pages) {
    const html = read(name);

    test(`${name}: the security policy allows this site only`, () => {
      const policy = policyOf(html);
      assert.equal(policy, policyOf(read('index.html')));
      for (const rule of ["default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "connect-src 'self'", "worker-src 'self' blob:", "style-src 'self'", "base-uri 'none'", "form-action 'none'"]) {
        assert.ok(policy?.includes(rule), rule);
      }
      assert.doesNotMatch(policy ?? '', /unsafe-inline|https?:|\*/);
      // A policy counts only for what comes after it.
      assert.ok(html.indexOf('Content-Security-Policy') < html.search(/<script|<link/));
    });

    test(`${name}: no script or style inside the page`, () => {
      assert.doesNotMatch(html, /<style|\sstyle=|\son\w+=|javascript:/);
      for (const [tag] of html.matchAll(/<script[^>]*>/g)) assert.match(tag, /src=/);
    });

    test(`${name}: nothing is loaded from elsewhere`, () => {
      for (const [, address = ''] of html.matchAll(/<(?:script|link|img)\b[^>]*?(?:src|href)="([^"]+)"/g)) {
        if (address.startsWith('https://pablobernabeu.github.io/stillsays/')) continue;
        assert.doesNotMatch(address, /^(?:https?:)?\/\//);
      }
    });

    test(`${name}: local links lead somewhere`, () => {
      for (const [, address = ''] of html.matchAll(/(?:href|src)="([^"#:]+)(?:#[^"]*)?"/g)) {
        const path = address.replace('/stillsays/', './');
        // The build adds the bundles, and the benchmark writes its results.
        if (/^(?:\.\/)?(?:main\.js|engine\/|evidence\.json)/.test(path)) continue;
        assert.ok(existsSync(new URL(path, folder)), address);
      }
    });

    test(`${name}: has a title, a language, one main heading and a way past the header`, () => {
      assert.match(html, /<html lang="en-GB">/);
      assert.match(html, /<title>[^<]{5,70}<\/title>/);
      assert.match(html, /<meta name="description" content="[^"]{30,220}">/);
      assert.equal([...html.matchAll(/<h1/g)].length, 1);
      assert.match(html, /<a class="skip" href="#content">/);
    });
  }
});

test('the manifest names icons that exist', () => {
  const { icons } = JSON.parse(read('site.webmanifest')) as { icons: { src: string }[] };
  for (const { src } of icons) assert.ok(existsSync(new URL(src, folder)), src);
});
