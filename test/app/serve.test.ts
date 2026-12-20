import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startServer, type RunningServer } from '../../scripts/serve.ts';

describe('the local server answers as GitHub Pages does', () => {
  let server: RunningServer;
  before(async () => {
    server = await startServer({ folder: resolve(import.meta.dirname, '../../public'), base: '/stillsays/' });
  });
  after(() => server.close());

  const get = async (path: string): Promise<{ status: number; url: string; text: string }> => {
    const response = await fetch(new URL(path, server.url));
    return { status: response.status, url: response.url, text: await response.text() };
  };

  test('the site stands below its own path, and the bare address leads there', async () => {
    for (const path of ['/', '/stillsays', '/stillsays/']) {
      const { status, url, text } = await get(path);
      assert.deepEqual([status, url], [200, server.url], path);
      assert.match(text, /<title>StillSays/);
    }
  });

  test('a page is found without its ending', async () => {
    const { status, text } = await get('about');
    assert.equal(status, 200);
    assert.match(text, /<h1>About StillSays<\/h1>/);
  });

  test('a wrong address gets the page that says so, with the status of a missing page', async () => {
    for (const path of ['no/such/page', 'about.html/x', 'fonts/']) {
      const { status, text } = await get(path);
      assert.equal(status, 404, path);
      assert.match(text, /There is no page at this address/);
    }
    assert.equal((await get('/elsewhere')).text, 'Not found');
  });
});
