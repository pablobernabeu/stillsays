import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import { startServer, type RunningServer } from '../scripts/serve.ts';
import { KEEP_WHOLE, KEEP_WHOLE_LIMIT, SITE_CACHE_PREFIX } from '../src/app/offline-copy.ts';
import { buildFirstVersion, type FirstVersion } from './first-version.ts';
import { compare, expect, hasModel, LETTER, NOT_FOUND, places, results, test } from './site.ts';

// These tests need the offline copy, and the routes of the others would not reach it.
test.use({
  serviceWorkers: 'allow',
  // A build without test results has no evidence.json to keep.
  expectedErrors: [/Failed to load resource/],
});

const dist = resolve(import.meta.dirname, '../dist');

const KEEP = 'Keep a copy on this computer';
const REMOVE = 'Remove the copy';
const NONE = 'No copy of the site is kept in this browser.';
const KEPT = 'A copy of the site is kept in this browser, so its pages open without a connection.';
const REMOVED = 'The copy was removed, so the pages need a connection again.';
const TOO_SLOW = 'The browser took too long to keep the copy, so it was not kept. Close any other tabs of this site, then reload this page and try again.';
const REMOVED_MEANWHILE = 'The copy was removed while it was being made, probably in another tab of this site, so it was not kept. Try again if you still want one.';
const NOT_REMOVED = 'The copy could not be removed. Clearing the data of this site in the settings of the browser removes it as well.';
const NEWER = 'A newer version of this page is ready.';

const status = (page: Page): Locator => page.locator('.offline-copy [role="status"]');

/** Everything that the site could leave in the browser. */
function stored(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(async () => ({
    workers: (await navigator.serviceWorker.getRegistrations()).map(({ scope }) => scope),
    caches: (await caches.keys()).sort(),
    local: { ...localStorage },
    session: { ...sessionStorage },
    databases: await indexedDB.databases(),
    cookies: document.cookie,
  }));
}

/** The address of each worker of the site's registration, newest first. */
function workerScripts(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return [registration?.installing, registration?.waiting, registration?.active].flatMap((worker) => (worker ? [worker.scriptURL] : []));
  });
}

/** The address of the worker that serves the page, or null for a page that came from the network. */
const controller = (page: Page): Promise<string | null> => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? null);

/** How many files the copy of the site holds, or -1 where there is no copy. */
function copiedFiles(page: Page): Promise<number> {
  return page.evaluate(async (prefix) => {
    const name = (await caches.keys()).find((key) => key.startsWith(prefix));
    return name === undefined ? -1 : (await (await caches.open(name)).keys()).length;
  }, SITE_CACHE_PREFIX);
}

/** Makes the page's wait for the worker's answer pass in half a second, from now on. */
async function shortenWait(page: Page): Promise<void> {
  await page.evaluate((limit) => {
    const wait = globalThis.setTimeout;
    globalThis.setTimeout = ((handler: TimerHandler, milliseconds?: number, ...rest: unknown[]) => wait(handler, milliseconds === limit ? 500 : milliseconds, ...rest)) as typeof setTimeout;
  }, KEEP_WHOLE_LIMIT);
}

async function keepCopy(page: Page): Promise<void> {
  await expect(status(page)).toHaveText(NONE);
  await page.getByRole('button', { name: KEEP }).click();
  await expect(status(page)).toHaveText(KEPT);
}

/** Stores a file as the translator stores a model, which no copy of the site may touch. */
async function plantModel(page: Page): Promise<void> {
  await page.evaluate(async () => (await caches.open('stillsays-models-v1')).put('models/x', new Response('kept')));
}

const modelKept = (page: Page): Promise<string | undefined> => page.evaluate(async () => (await caches.match('models/x'))?.text());

test('a visit stores nothing in the browser until the visitor asks', async ({ page }) => {
  await page.goto('./');
  await compare(page, LETTER);
  // The offer of a translation looks for a model that is already there. The next page would remove an empty store.
  if (hasModel('es')) {
    await expect(results(page)).toContainText(/It downloads \d+\sMB once\./);
    expect(await stored(page)).toMatchObject({ caches: [] });
  }
  await page.goto('./evidence.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tests of the checks');
  await page.goto('./about.html');
  await expect(page.getByRole('button', { name: KEEP })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(await stored(page)).toEqual({ workers: [], caches: [], local: {}, session: {}, databases: [], cookies: '' });
});

// The About page asks visitors to test the privacy claim this way, and most of them keep no copy.
test('the test of privacy on the About page works without a copy', async ({ page, context }) => {
  // The page starts its comparison worker once it is idle, which is why the steps say to wait a few seconds.
  const worker = page.waitForResponse((response) => response.url().endsWith('/background.js'));
  await page.goto('./');
  await (await worker).finished();
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await compare(page, LETTER);
  await expect(places(page)).toHaveCount(1);
  expect(await stored(page)).toMatchObject({ workers: [], caches: [] });
});

test('the copy is kept when the visitor asks, and then every page works without a connection', async ({ page, context }) => {
  await page.goto('./about.html');
  await keepCopy(page);
  await expect(page.getByRole('button', { name: REMOVE })).toBeFocused();
  expect(await stored(page)).toMatchObject({
    workers: [new URL('./', page.url()).href],
    caches: [expect.stringMatching(/^stillsays-site-[0-9a-f]{12}$/)],
  });
  // The mark tells a copy kept on request from one that version 0.1.0 kept without asking.
  expect(await workerScripts(page)).toEqual([new URL('service-worker.js?kept=1', page.url()).href]);
  await context.setOffline(true);
  await page.goto('./');
  await compare(page, LETTER);
  await expect(places(page)).toHaveCount(1);
  expect(await page.evaluate(() => document.fonts.check('16px Inter') && document.fonts.check('16px Spectral'))).toBe(true);
  await page.goto('./evidence.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tests of the checks');
  await page.goto('./about.html');
  await expect(status(page)).toHaveText(KEPT);
});

test('removing the copy unregisters the worker and deletes its files, and leaves the models alone', async ({ page }) => {
  await page.goto('./about.html');
  await keepCopy(page);
  await plantModel(page);
  await page.getByRole('button', { name: REMOVE }).click();
  await expect(status(page)).toHaveText(REMOVED);
  await expect(page.getByRole('button', { name: KEEP })).toBeFocused();
  // The worker serves this page until it is closed, and a request must not make its cache again.
  expect(await page.evaluate(async () => navigator.serviceWorker.controller !== null && (await fetch('robots.txt')).ok)).toBe(true);
  expect(await stored(page)).toMatchObject({ workers: [], caches: ['stillsays-models-v1'] });
  await page.reload();
  await expect(status(page)).toHaveText(NONE);
  expect(await stored(page)).toMatchObject({ workers: [], caches: ['stillsays-models-v1'] });
});

test('a copy kept again in the same tab after it was removed holds every file, and every page then works without a connection', async ({ page, context }) => {
  await page.goto('./about.html');
  await keepCopy(page);
  await page.getByRole('button', { name: REMOVE }).click();
  await expect(status(page)).toHaveText(REMOVED);
  expect(await stored(page)).toMatchObject({ workers: [], caches: [] });
  // The worker still serves this page, so the browser takes its registration back without installing the worker again.
  await page.getByRole('button', { name: KEEP }).click();
  await expect(status(page)).toHaveText(KEPT);
  await expect(page.getByRole('button', { name: REMOVE })).toBeFocused();
  expect(await stored(page)).toMatchObject({
    workers: [new URL('./', page.url()).href],
    caches: [expect.stringMatching(/^stillsays-site-[0-9a-f]{12}$/)],
  });
  expect(await workerScripts(page)).toEqual([new URL('service-worker.js?kept=1', page.url()).href]);
  // Every file of the build except the worker itself, which the browser keeps.
  const { files } = (await (await page.request.get('build.json')).json()) as { files: string[] };
  expect(await page.evaluate(async () => (await (await caches.open((await caches.keys())[0]!)).keys()).length)).toBe(files.filter((file) => file !== 'service-worker.js').length);
  await context.setOffline(true);
  await page.reload();
  await expect(status(page)).toHaveText(KEPT);
  await page.goto('./');
  await compare(page, LETTER);
  await expect(places(page)).toHaveCount(1);
  await page.goto('./evidence.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tests of the checks');
});

test('a copy kept again in another tab, while a tab that the worker serves stays open, holds every file and works without a connection', async ({ page, context }) => {
  await page.goto('./about.html');
  await keepCopy(page);
  await page.getByRole('button', { name: REMOVE }).click();
  await expect(status(page)).toHaveText(REMOVED);
  const other = await context.newPage();
  await other.goto('./about.html');
  await keepCopy(other);
  expect(await stored(other)).toMatchObject({
    workers: [new URL('./', other.url()).href],
    caches: [expect.stringMatching(/^stillsays-site-[0-9a-f]{12}$/)],
  });
  const { files } = (await (await other.request.get('build.json')).json()) as { files: string[] };
  expect(await other.evaluate(async () => (await (await caches.open((await caches.keys())[0]!)).keys()).length)).toBe(files.filter((file) => file !== 'service-worker.js').length);
  await context.setOffline(true);
  for (const tab of [other, page]) {
    await tab.reload();
    await expect(status(tab)).toHaveText(KEPT);
  }
});

test('a copy kept again after one that the browser left empty holds every file', async ({ page, context }) => {
  await page.goto('./about.html');
  await keepCopy(page);
  await page.getByRole('button', { name: REMOVE }).click();
  await expect(status(page)).toHaveText(REMOVED);
  // What a copy leaves when the browser stops the worker after it made the cache and before it stored the files.
  const { version, files } = (await (await page.request.get('build.json')).json()) as { version: string; files: string[] };
  await page.evaluate(async (name) => void (await caches.open(name)), `${SITE_CACHE_PREFIX}${version}`);
  expect(await copiedFiles(page)).toBe(0);
  await page.getByRole('button', { name: KEEP }).click();
  await expect(status(page)).toHaveText(KEPT);
  expect(await copiedFiles(page)).toBe(files.filter((file) => file !== 'service-worker.js').length);
  await context.setOffline(true);
  await page.goto('./evidence.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tests of the checks');
});

/** A copy of the build at an address of its own, to which a test deploys a newer version. */
interface OwnSite {
  /** The visitor's browser. The shared watch knows the usual address only. */
  context: BrowserContext;
  url: string;
  folder: string;
  /** Deploys a newer version, with a mark in the heading of the About page, and returns its version code. */
  deploy(): string;
}

async function withOwnSite(browser: Browser, run: (site: OwnSite) => Promise<void>): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), 'stillsays-'));
  cpSync(dist, folder, { recursive: true, filter: (path) => !path.startsWith(join(dist, 'models')) });
  const server = await startServer({ folder });
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  const faults: string[] = [];
  context.on('weberror', (error) => faults.push(error.error().message));
  const { version } = JSON.parse(readFileSync(join(dist, 'build.json'), 'utf8')) as { version: string };
  const deploy = (): string => {
    const next = `${version}-next`;
    for (const file of ['service-worker.js', 'build.json']) {
      writeFileSync(join(folder, file), readFileSync(join(dist, file), 'utf8').replaceAll(version, next));
    }
    writeFileSync(join(folder, 'about.html'), readFileSync(join(dist, 'about.html'), 'utf8').replace('<h1>', '<h1>New: '));
    return next;
  };
  try {
    await run({ context, url: server.url, folder, deploy });
    expect(faults, 'faults on the pages').toEqual([]);
  } finally {
    await context.close();
    await server.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Opens the About page in a new tab, which the worker serves while the browser is offline. */
async function openOffline({ context, url }: OwnSite): Promise<Page> {
  await context.setOffline(true);
  const page = await context.newPage();
  await page.goto(`${url}about.html`);
  return page;
}

/** A point at which a test can hold the worker: just before it makes its cache, or before it fetches the list of files. */
type Point = 'open' | 'list';

/**
 * Code put in front of the worker's script in a test's own copy of the site.
 * A test can hold the worker while it makes its copy, just before it makes
 * its cache ('open') or before it fetches the list of files ('list'), from
 * the moment the worker starts or when a page asks. The worker tells the
 * pages when it reaches its cache and when it has stored the files.
 */
const holds = (from: readonly Point[]): string => `{
  const held = {};
  const hold = (point) => {
    let open;
    held[point] = { until: new Promise((resolve) => (open = resolve)), open };
  };
  ${JSON.stringify(from)}.forEach(hold);
  const at = (point) => held[point]?.until ?? Promise.resolve();
  const tell = (data) => self.clients.matchAll({ includeUncontrolled: true }).then((pages) => pages.forEach((page) => page.postMessage(data)));
  self.addEventListener('message', (event) => {
    const [verb, point] = String(event.data).split(' ');
    if (verb === 'test-hold') {
      hold(point);
      event.ports[0].postMessage('held');
    } else if (verb === 'test-release') held[point]?.open();
  });
  const openCache = CacheStorage.prototype.open;
  CacheStorage.prototype.open = function (name) {
    tell('test-opening');
    return at('open').then(() => openCache.call(this, name));
  };
  const send = self.fetch.bind(self);
  self.fetch = (input, init) => (String(input instanceof Request ? input.url : input).endsWith('build.json') ? at('list').then(() => send(input, init)) : send(input, init));
  const addAll = Cache.prototype.addAll;
  Cache.prototype.addAll = function (requests) {
    return addAll.call(this, requests).finally(() => tell('test-stored'));
  };
}
`;

/** Puts the holds in front of the worker's script, with the worker held from its start at the points given. */
function addHolds({ folder }: OwnSite, from: readonly Point[] = []): void {
  const script = join(folder, 'service-worker.js');
  writeFileSync(script, holds(from) + readFileSync(script, 'utf8'));
}

/** Waits until the worker tells the page the given news. Call it before the step that leads to the news. */
function news(page: Page, data: string): Promise<void> {
  return page.evaluate((expected) => new Promise<void>((done) => navigator.serviceWorker.addEventListener('message', (event) => event.data === expected && done())), data);
}

/** Holds the worker that serves the page at the given point of its copy. */
async function hold(page: Page, point: Point): Promise<void> {
  await page.evaluate(
    (message) =>
      new Promise<void>((done) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => done();
        navigator.serviceWorker.controller?.postMessage(message, [channel.port2]);
      }),
    `test-hold ${point}`,
  );
}

/** Lets the held worker go on, and waits until it has stored the files of its copy. */
async function release(page: Page, point: Point): Promise<void> {
  const filled = news(page, 'test-stored');
  await page.evaluate((message) => navigator.serviceWorker.controller?.postMessage(message), `test-release ${point}`);
  await filled;
}

/** Lets a worker that is still installing go on, where the browser has not let it go already. */
async function releaseInstall(page: Page, point: Point): Promise<void> {
  await page.evaluate(async (message) => (await navigator.serviceWorker.getRegistration())?.installing?.postMessage(message), `test-release ${point}`);
}

/** Leaves the copy as the browser leaves it when it stops the worker during a copy and the page that asked is closed: the worker, with its cache empty. */
async function emptyCopy(page: Page): Promise<void> {
  await page.evaluate(async (prefix) => {
    const name = (await caches.keys()).find((key) => key.startsWith(prefix))!;
    await caches.delete(name);
    await caches.open(name);
  }, SITE_CACHE_PREFIX);
}

test('a copy that the worker finishes after the page has stopped waiting and removed it leaves nothing behind', async ({ browser }) => {
  await withOwnSite(browser, async (site) => {
    addHolds(site);
    const visitor = await site.context.newPage();
    await visitor.goto(`${site.url}about.html`);
    await keepCopy(visitor);
    await visitor.getByRole('button', { name: REMOVE }).click();
    await expect(status(visitor)).toHaveText(REMOVED);
    // The worker waits for the list of files, as on a slow connection, until the page has given up.
    await hold(visitor, 'list');
    await shortenWait(visitor);
    await visitor.getByRole('button', { name: KEEP }).click();
    await expect(status(visitor)).toHaveText(TOO_SLOW);
    expect(await stored(visitor)).toMatchObject({ workers: [], caches: [] });
    await release(visitor, 'list');
    expect(await stored(visitor)).toMatchObject({ workers: [], caches: [] });
  });
});

// Before the worker makes its cache, it fills a new one and answers that its copy is whole. After, its files go into a cache that no name leads to, and it answers that it has none.
for (const point of ['open', 'list'] as const) {
  test(`a copy that another tab removes while the worker makes it again (held at '${point}') is said to have been removed, and leaves nothing behind`, async ({ browser }) => {
    await withOwnSite(browser, async (site) => {
      addHolds(site);
      const visitor = await site.context.newPage();
      await visitor.goto(`${site.url}about.html`);
      await keepCopy(visitor);
      // Another tab opened while the copy was kept, and still offers to remove it.
      const other = await site.context.newPage();
      await other.goto(`${site.url}about.html`);
      await expect(status(other)).toHaveText(KEPT);
      await visitor.getByRole('button', { name: REMOVE }).click();
      await expect(status(visitor)).toHaveText(REMOVED);
      await hold(visitor, point);
      const opening = news(visitor, 'test-opening');
      await visitor.getByRole('button', { name: KEEP }).click();
      await opening;
      // The page has registered the worker again and asked it, and the other tab removes the copy.
      await other.getByRole('button', { name: REMOVE }).click();
      await expect(status(other)).toHaveText(REMOVED);
      await release(visitor, point);
      await expect(status(visitor)).toHaveText(REMOVED_MEANWHILE);
      expect(await stored(visitor)).toMatchObject({ workers: [], caches: [] });
    });
  });
}

test('a page that opens while the worker makes the copy for another tab says that none is kept yet, and leaves that copy to be made', async ({ browser }) => {
  await withOwnSite(browser, async (site) => {
    addHolds(site);
    const visitor = await site.context.newPage();
    await visitor.goto(`${site.url}about.html`);
    await keepCopy(visitor);
    await visitor.getByRole('button', { name: REMOVE }).click();
    await expect(status(visitor)).toHaveText(REMOVED);
    // The worker makes its cache again and is held before it fetches the list of files.
    await hold(visitor, 'list');
    const opening = news(visitor, 'test-opening');
    await visitor.getByRole('button', { name: KEEP }).click();
    await opening;
    const other = await site.context.newPage();
    await other.goto(`${site.url}about.html`);
    await expect(status(other)).toHaveText(NONE);
    await expect(other.getByRole('button', { name: KEEP })).toBeVisible();
    expect(await stored(other)).toMatchObject({ workers: [site.url], caches: [expect.stringMatching(/^stillsays-site-[0-9a-f]{12}$/)] });
    await release(visitor, 'list');
    await expect(status(visitor)).toHaveText(KEPT);
    await other.reload();
    await expect(status(other)).toHaveText(KEPT);
  });
});

test('a page that opens where the browser stopped the worker during its copy says that none is kept and offers to keep one, which makes the copy whole', async ({ page, context }) => {
  await page.goto('./about.html');
  await keepCopy(page);
  await emptyCopy(page);
  await page.reload();
  await expect(status(page)).toHaveText(NONE);
  await expect(page.getByRole('button', { name: KEEP })).toBeVisible();
  await expect(page.getByRole('button', { name: REMOVE })).toBeHidden();
  // The page cannot tell this worker from one that makes the copy for another tab, so it leaves it to the next press.
  expect(await stored(page)).toMatchObject({ workers: [new URL('./', page.url()).href], caches: [expect.stringMatching(/^stillsays-site-[0-9a-f]{12}$/)] });
  expect(await copiedFiles(page)).toBe(0);
  await page.getByRole('button', { name: KEEP }).click();
  await expect(status(page)).toHaveText(KEPT);
  const { files } = (await (await page.request.get('build.json')).json()) as { files: string[] };
  expect(await copiedFiles(page)).toBe(files.filter((file) => file !== 'service-worker.js').length);
  await context.setOffline(true);
  await page.reload();
  await expect(status(page)).toHaveText(KEPT);
  await page.goto('./evidence.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tests of the checks');
});

test('keeping the copy stops waiting at the limit while the browser installs the worker, and leaves nothing once the install has ended', async ({ browser }) => {
  await withOwnSite(browser, async (site) => {
    // The worker is held from its start before it fetches the list of files, as on a connection that stops.
    addHolds(site, ['list']);
    const visitor = await site.context.newPage();
    await visitor.goto(`${site.url}about.html`);
    await expect(status(visitor)).toHaveText(NONE);
    await shortenWait(visitor);
    await visitor.getByRole('button', { name: KEEP }).click();
    await expect(status(visitor)).toHaveText(TOO_SLOW);
    await expect(visitor.getByRole('button', { name: KEEP })).not.toHaveAttribute('aria-disabled');
    // The browser unregisters the worker once its install has ended, and the page then removes the copy's files.
    await releaseInstall(visitor, 'list');
    await expect.poll(() => stored(visitor)).toMatchObject({ workers: [], caches: [] });
  });
});

test('keeping the copy stops waiting at the limit while a newer version that the browser finds installs, and removes the copy once the install has ended', async ({ browser }) => {
  await withOwnSite(browser, async (site) => {
    const visitor = await site.context.newPage();
    await visitor.goto(`${site.url}about.html`);
    await keepCopy(visitor);
    // The worker that serves the page stays with it after the removal, and keeping the copy again takes it back and looks for a newer version.
    await visitor.getByRole('button', { name: REMOVE }).click();
    await expect(status(visitor)).toHaveText(REMOVED);
    // The newer version's worker is held from its start before it fetches the list of files.
    site.deploy();
    addHolds(site, ['list']);
    await shortenWait(visitor);
    await visitor.getByRole('button', { name: KEEP }).click();
    await expect(status(visitor)).toHaveText(TOO_SLOW);
    await expect(visitor.getByRole('button', { name: KEEP })).not.toHaveAttribute('aria-disabled');
    await releaseInstall(visitor, 'list');
    await expect.poll(() => stored(visitor)).toMatchObject({ workers: [], caches: [] });
  });
});

test('removing the copy deletes its files even where the browser refuses to unregister the worker, and says that it was not removed', async ({ page, context }) => {
  await context.addInitScript(() => {
    if (typeof ServiceWorkerRegistration === 'undefined') return;
    ServiceWorkerRegistration.prototype.unregister = () => Promise.reject(new DOMException('refused', 'UnknownError'));
  });
  await page.goto('./about.html');
  await keepCopy(page);
  await plantModel(page);
  await page.getByRole('button', { name: REMOVE }).click();
  await expect(status(page)).toHaveText(NOT_REMOVED);
  // Without its files, the worker fetches every page from the network, and the page then offers to keep a copy again.
  expect(await stored(page)).toMatchObject({ workers: [new URL('./', page.url()).href], caches: ['stillsays-models-v1'] });
  await page.reload();
  await expect(status(page)).toHaveText(NONE);
  expect(await modelKept(page)).toBe('kept');
});

test('a copy kept again while a newer version waits is that version, which takes over at once, and the note still loads it', async ({ browser }) => {
  await withOwnSite(browser, async (site) => {
    const visitor = await site.context.newPage();
    await visitor.goto(`${site.url}about.html`);
    await keepCopy(visitor);
    const next = site.deploy();
    await visitor.reload();
    await expect(visitor.getByText(NEWER)).toBeVisible();
    await visitor.getByRole('button', { name: REMOVE }).click();
    await expect(status(visitor)).toHaveText(REMOVED);
    await visitor.getByRole('button', { name: KEEP }).click();
    await expect(status(visitor)).toHaveText(KEPT);
    // The older version has no copy left and fetches every file from the server, which holds the newer one.
    await expect.poll(() => workerScripts(visitor)).toEqual([`${site.url}service-worker.js?kept=1`]);
    expect(await visitor.evaluate(() => caches.keys())).toEqual([`stillsays-site-${next}`]);
    const other = await openOffline(site);
    await expect(other.getByRole('heading', { level: 1 })).toContainText('New: ');
    await expect(status(other)).toHaveText(KEPT);
    // The page of the older version still offers the newer one, and its button loads it.
    await Promise.all([visitor.waitForEvent('load'), visitor.getByRole('button', { name: 'Reload now' }).click()]);
    await expect(visitor.getByRole('heading', { level: 1 })).toContainText('New: ');
  });
});

test('the note in a second tab still loads the newer version once the first tab has taken it', async ({ browser }) => {
  await withOwnSite(browser, async (site) => {
    const first = await site.context.newPage();
    await first.goto(`${site.url}about.html`);
    await keepCopy(first);
    site.deploy();
    await first.reload();
    const second = await site.context.newPage();
    await second.goto(`${site.url}about.html`);
    for (const tab of [first, second]) {
      await expect(tab.getByText(NEWER)).toBeVisible();
      await Promise.all([tab.waitForEvent('load'), tab.getByRole('button', { name: 'Reload now' }).click()]);
      await expect(tab.getByRole('heading', { level: 1 })).toContainText('New: ');
    }
  });
});

test('a copy kept again after a newer version was deployed, while a page of the older one stays open, is the newer version', async ({ browser }) => {
  await withOwnSite(browser, async (site) => {
    const visitor = await site.context.newPage();
    await visitor.goto(`${site.url}about.html`);
    await keepCopy(visitor);
    // The browser has not looked for the newer version yet, and the older worker cannot copy files that the server no longer holds.
    const next = site.deploy();
    await visitor.getByRole('button', { name: REMOVE }).click();
    await expect(status(visitor)).toHaveText(REMOVED);
    await visitor.getByRole('button', { name: KEEP }).click();
    await expect(status(visitor)).toHaveText(KEPT);
    await expect.poll(() => workerScripts(visitor)).toEqual([`${site.url}service-worker.js?kept=1`]);
    expect(await visitor.evaluate(() => caches.keys())).toEqual([`stillsays-site-${next}`]);
    const other = await openOffline(site);
    await expect(other.getByRole('heading', { level: 1 })).toContainText('New: ');
    await expect(status(other)).toHaveText(KEPT);
  });
});

test('a copy kept again behind a worker that does not know the request, as one of version 0.1.1, is made by the newer version without waiting', async ({ browser }) => {
  await withOwnSite(browser, async (site) => {
    // Such a worker keeps and serves its copy as the current one does, but never answers the request to make it again.
    const script = join(site.folder, 'service-worker.js');
    writeFileSync(script, readFileSync(script, 'utf8').replace(`"${KEEP_WHOLE}"`, `"${KEEP_WHOLE}-unknown"`));
    const visitor = await site.context.newPage();
    await visitor.goto(`${site.url}about.html`);
    // The page of version 0.1.1 sent no request once its worker had taken over.
    await visitor.evaluate(async () => {
      await navigator.serviceWorker.register('service-worker.js?kept=1');
      await navigator.serviceWorker.ready;
    });
    await visitor.reload();
    await expect(status(visitor)).toHaveText(KEPT);
    await visitor.getByRole('button', { name: REMOVE }).click();
    await expect(status(visitor)).toHaveText(REMOVED);
    const next = site.deploy();
    await visitor.getByRole('button', { name: KEEP }).click();
    await expect(status(visitor)).toHaveText(KEPT);
    await expect.poll(() => workerScripts(visitor)).toEqual([`${site.url}service-worker.js?kept=1`]);
    expect(await visitor.evaluate(() => caches.keys())).toEqual([`stillsays-site-${next}`]);
    const other = await openOffline(site);
    await expect(other.getByRole('heading', { level: 1 })).toContainText('New: ');
    await expect(status(other)).toHaveText(KEPT);
  });
});

test('a new version waits until the user asks for it, and leaves the models alone', async ({ context }) => {
  const folder = mkdtempSync(join(tmpdir(), 'stillsays-'));
  cpSync(dist, folder, { recursive: true, filter: (path) => !path.startsWith(join(dist, 'models')) });
  const server = await startServer({ folder });
  // The shared watch knows the usual address only, so this test uses a page of its own.
  const own = await context.browser()!.newContext({ serviceWorkers: 'allow' });
  try {
    const visitor = await own.newPage();
    await visitor.goto(`${server.url}about.html`);
    await keepCopy(visitor);
    await plantModel(visitor);

    const script = join(folder, 'service-worker.js');
    const { version } = JSON.parse(readFileSync(join(folder, 'build.json'), 'utf8')) as { version: string };
    const next = `${version}-next`;
    for (const file of [script, join(folder, 'build.json')]) {
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll(version, next));
    }
    writeFileSync(join(folder, 'about.html'), readFileSync(join(folder, 'about.html'), 'utf8').replace('<h1>', '<h1>New: '));

    await visitor.reload();
    await expect(visitor.getByText(NEWER)).toBeVisible();
    expect(await visitor.evaluate(() => caches.keys())).toEqual(
      expect.arrayContaining([`stillsays-site-${version}`, `stillsays-site-${next}`]),
    );
    await Promise.all([visitor.waitForEvent('load'), visitor.getByRole('button', { name: 'Reload now' }).click()]);
    await expect.poll(() => visitor.evaluate(async () => (await caches.keys()).sort())).toEqual(['stillsays-models-v1', `stillsays-site-${next}`]);
    expect(await modelKept(visitor)).toBe('kept');
    await visitor.goto(`${server.url}about.html`);
    await expect(visitor.getByRole('heading', { level: 1 })).toContainText('New: ');
    await visitor.close();
  } finally {
    await own.close();
    await server.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

/**
 * Version 0.1.0 kept a copy on every visit, without asking. These tests build
 * that version from its tag, let a visitor keep its copy, deploy the current
 * build at the same address and follow the visitor's return.
 */
test.describe('a copy that version 0.1.0 kept without asking', () => {
  let first: FirstVersion;
  test.beforeAll(() => {
    first = buildFirstVersion();
  });
  test.afterAll(() => first?.remove());

  interface Visit {
    context: BrowserContext;
    server: RunningServer;
    /** Faults that the pages reported. */
    faults: string[];
  }

  /** Replaces every file of the site, as a deployment does. */
  function deploy(from: string, folder: string): void {
    rmSync(folder, { recursive: true, force: true });
    cpSync(from, folder, { recursive: true, filter: (path) => !path.startsWith(join(from, 'models')) });
  }

  /** A visit to version 0.1.0, which keeps its copy. The current build is then deployed at the same address. */
  async function visitFirstVersion(browser: Browser, folder: string): Promise<Visit> {
    deploy(first.dist, folder);
    const server = await startServer({ folder, base: '/stillsays/' });
    const context = await browser.newContext({ serviceWorkers: 'allow' });
    const faults: string[] = [];
    context.on('weberror', (error) => faults.push(error.error().message));
    context.on('console', (message) => {
      // The page for wrong addresses, and the page that looks at what is left, are served with the status 404.
      if (message.type() === 'error' && !NOT_FOUND.test(message.text())) faults.push(message.text());
    });
    const page = await context.newPage();
    await page.goto(server.url);
    await expect.poll(() => controller(page)).toBe(`${server.url}service-worker.js`);
    await plantModel(page);
    expect(await stored(page)).toMatchObject({
      workers: [server.url],
      caches: ['stillsays-models-v1', `stillsays-site-${first.version}`],
    });
    await page.close();
    deploy(dist, folder);
    return { context, server, faults };
  }

  /** What is left, seen from a page of the same address that runs no script of the site and that no worker serves. */
  async function leftOver({ context, server }: Visit): Promise<Record<string, unknown>> {
    const page = await context.newPage();
    try {
      await page.goto(new URL('/elsewhere', server.url).href);
      return await stored(page);
    } finally {
      await page.close();
    }
  }

  const nothingLeft = { workers: [], caches: ['stillsays-models-v1'], local: {}, session: {}, databases: [], cookies: '' };

  /** Sends every request of the page past the workers, as a reload with Shift does. Chrome has a switch for it in its own tools. */
  async function bypassWorkers({ context }: Visit, page: Page): Promise<void> {
    const devtools = await context.newCDPSession(page);
    await devtools.send('Network.enable');
    await devtools.send('Network.setBypassServiceWorker', { bypass: true });
  }

  async function withVisit(browser: Browser, run: (visit: Visit) => Promise<void>): Promise<void> {
    const folder = mkdtempSync(join(tmpdir(), 'stillsays-'));
    let visit: Visit | undefined;
    try {
      visit = await visitFirstVersion(browser, folder);
      await run(visit);
      expect(visit.faults, 'faults on the pages').toEqual([]);
    } finally {
      await visit?.context.close();
      await visit?.server.close();
      rmSync(folder, { recursive: true, force: true });
    }
  }

  test('removes itself once the visitor takes the newer version, and the next visit stores nothing', async ({ browser }) => {
    await withVisit(browser, async (visit) => {
      const page = await visit.context.newPage();
      const about = `${visit.server.url}about.html`;
      // The server holds the current build, so this page of version 0.1.0 comes from the old copy.
      // The browser then fetches the current worker.
      await page.goto(about);
      expect(await controller(page)).toBe(`${visit.server.url}service-worker.js`);
      await expect(page.locator('.offline-copy')).toHaveCount(0);
      await page.evaluate(() => Object.assign(window, { untouched: true }));
      await expect(page.getByText(NEWER)).toBeVisible();
      // The current worker waits at the bare address, has stored nothing and has not reloaded the page.
      expect(await workerScripts(page)).toEqual([`${visit.server.url}service-worker.js`, `${visit.server.url}service-worker.js`]);
      expect(await stored(page)).toMatchObject({ caches: ['stillsays-models-v1', `stillsays-site-${first.version}`] });
      expect(await page.evaluate(() => 'untouched' in window)).toBe(true);

      // The page of version 0.1.0 reloads itself once the current worker has taken over.
      await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Reload now' }).click()]);
      await expect(status(page)).toHaveText(NONE);
      expect(await page.evaluate(() => 'untouched' in window)).toBe(false);
      await expect.poll(() => leftOver(visit)).toEqual(nothingLeft);
      expect(await modelKept(page)).toBe('kept');

      await page.goto(about);
      expect(await controller(page)).toBeNull();
      await expect(status(page)).toHaveText(NONE);
      await page.waitForLoadState('networkidle');
      expect(await stored(page)).toEqual(nothingLeft);
    });
  });

  test('removes itself once the visitor closes the page, and a copy can then be kept on request', async ({ browser }) => {
    await withVisit(browser, async (visit) => {
      const page = await visit.context.newPage();
      await page.goto(visit.server.url);
      await expect(page.getByText(NEWER)).toBeVisible();
      await page.close();
      await expect.poll(() => leftOver(visit)).toEqual(nothingLeft);

      const about = await visit.context.newPage();
      await about.goto(`${visit.server.url}about.html`);
      expect(await controller(about)).toBeNull();
      await keepCopy(about);
      expect(await workerScripts(about)).toEqual([`${visit.server.url}service-worker.js?kept=1`]);
      const { version } = JSON.parse(readFileSync(join(dist, 'build.json'), 'utf8')) as { version: string };
      expect(await stored(about)).toMatchObject({ caches: ['stillsays-models-v1', `stillsays-site-${version}`] });
      await visit.context.setOffline(true);
      await about.goto(visit.server.url);
      await compare(about, LETTER);
      await expect(places(about)).toHaveCount(1);
      await about.goto(`${visit.server.url}about.html`);
      await expect(status(about)).toHaveText(KEPT);
    });
  });

  test('gives way to a copy that the visitor asks for on the page that the newer version loaded', async ({ browser }) => {
    await withVisit(browser, async (visit) => {
      const page = await visit.context.newPage();
      await page.goto(`${visit.server.url}about.html`);
      await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Reload now' }).click()]);
      await keepCopy(page);
      expect(await workerScripts(page)).toEqual([`${visit.server.url}service-worker.js?kept=1`]);
      await visit.context.setOffline(true);
      await page.goto(visit.server.url);
      await compare(page, LETTER);
      await page.goto(`${visit.server.url}about.html`);
      await expect(status(page)).toHaveText(KEPT);
    });
  });

  test('is removed by a page that the old worker does not serve, as after a reload that bypasses it', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'The requests are sent past the worker with a switch of Chrome.');
    await withVisit(browser, async (visit) => {
      const page = await visit.context.newPage();
      await bypassWorkers(visit, page);
      expect((await page.goto(`${visit.server.url}about.html`))?.fromServiceWorker()).toBe(false);
      await expect(status(page)).toHaveText(NONE);
      await expect.poll(() => leftOver(visit)).toEqual(nothingLeft);
      expect(await modelKept(page)).toBe('kept');
    });
  });

  test('is removed by the page for wrong addresses, which is served at any address', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'The requests are sent past the worker with a switch of Chrome.');
    await withVisit(browser, async (visit) => {
      const page = await visit.context.newPage();
      await bypassWorkers(visit, page);
      const response = await page.goto(`${visit.server.url}no/such/page`);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect.poll(() => leftOver(visit)).toEqual(nothingLeft);
    });
  });

  test('leaves nothing behind when a page of version 0.1.0 stays open in another tab', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'The requests are sent past the worker with a switch of Chrome.');
    await withVisit(browser, async (visit) => {
      const old = await visit.context.newPage();
      await old.goto(`${visit.server.url}about.html`);
      expect(await controller(old)).toBe(`${visit.server.url}service-worker.js`);
      const page = await visit.context.newPage();
      await bypassWorkers(visit, page);
      await page.goto(`${visit.server.url}about.html`);
      await expect(status(page)).toHaveText(NONE);
      // The old worker still serves the open page, and a request from it opens its cache again, empty.
      expect(await old.evaluate(async () => (await fetch('robots.txt')).ok)).toBe(true);
      expect(await stored(page)).toMatchObject({ workers: [], caches: ['stillsays-models-v1', `stillsays-site-${first.version}`] });
      await old.close();
      const next = await visit.context.newPage();
      await next.goto(`${visit.server.url}about.html`);
      await expect(status(next)).toHaveText(NONE);
      await expect.poll(() => leftOver(visit)).toEqual(nothingLeft);
    });
  });
});
