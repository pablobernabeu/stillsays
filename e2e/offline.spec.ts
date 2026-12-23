import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import { startServer, type RunningServer } from '../scripts/serve.ts';
import { KEEP_WHOLE } from '../src/app/offline-copy.ts';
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How it was tested');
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How it was tested');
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How it was tested');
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
