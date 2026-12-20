import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { startServer } from '../scripts/serve.ts';
import { compare, expect, LETTER, places, test } from './site.ts';

// These tests need the offline copy, and the routes of the others would not reach it.
test.use({
  serviceWorkers: 'allow',
  // A build without test results has no evidence.json to keep.
  expectedErrors: [/Failed to load resource/],
});

const dist = resolve(import.meta.dirname, '../dist');

test('every page works without a connection after the first visit', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await compare(page, LETTER);
  await expect(places(page)).toHaveCount(1);
  expect(await page.evaluate(() => document.fonts.check('16px Inter') && document.fonts.check('16px Spectral'))).toBe(true);
  await page.goto('./about.html');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('./evidence.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How it was tested');
});

test('a new version waits until the user asks for it, and leaves the models alone', async ({ context }) => {
  const folder = mkdtempSync(join(tmpdir(), 'stillsays-'));
  cpSync(dist, folder, { recursive: true, filter: (path) => !path.startsWith(join(dist, 'models')) });
  const server = await startServer({ folder });
  // The shared watch knows the usual address only, so this test uses a page of its own.
  const own = await context.browser()!.newContext({ serviceWorkers: 'allow' });
  try {
    const visitor = await own.newPage();
    await visitor.goto(server.url);
    await visitor.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const models = await caches.open('stillsays-models-v1');
      await models.put('models/x', new Response('kept'));
    });

    const script = join(folder, 'service-worker.js');
    const { version } = JSON.parse(readFileSync(join(folder, 'build.json'), 'utf8')) as { version: string };
    const next = `${version}-next`;
    for (const file of [script, join(folder, 'build.json')]) {
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll(version, next));
    }
    writeFileSync(join(folder, 'about.html'), readFileSync(join(folder, 'about.html'), 'utf8').replace('<h1>', '<h1>New: '));

    await visitor.reload();
    await expect(visitor.getByText('A newer version of this page is ready.')).toBeVisible();
    expect(await visitor.evaluate(() => caches.keys())).toEqual(
      expect.arrayContaining([`stillsays-site-${version}`, `stillsays-site-${next}`]),
    );
    await Promise.all([visitor.waitForEvent('load'), visitor.getByRole('button', { name: 'Reload now' }).click()]);
    await expect.poll(() => visitor.evaluate(async () => (await caches.keys()).sort())).toEqual(['stillsays-models-v1', `stillsays-site-${next}`]);
    expect(await visitor.evaluate(async () => (await caches.match('models/x'))?.text())).toBe('kept');
    await visitor.goto(`${server.url}about.html`);
    await expect(visitor.getByRole('heading', { level: 1 })).toContainText('New: ');
    await visitor.close();
  } finally {
    await own.close();
    await server.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
