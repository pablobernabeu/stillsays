import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { startServer, type RunningServer } from '../../scripts/serve.ts';

describe('the local server', () => {
  let parent = '';
  let server: RunningServer;

  before(async () => {
    parent = await mkdtemp(join(tmpdir(), 'stillsays-serve-'));
    const folder = join(parent, 'site');
    await mkdir(join(folder, 'about us'), { recursive: true });
    await mkdir(join(folder, 'empty'));
    await writeFile(join(parent, 'secret.txt'), 'secret');
    await writeFile(join(folder, 'index.html'), 'home');
    await writeFile(join(folder, 'about us', 'index.html'), 'about');
    for (const name of ['a.js', 'a.css', 'a.wasm', 'a.json', 'a.webmanifest', 'a.woff2', 'model.bin.gz']) {
      await writeFile(join(folder, name), 'content');
    }
    server = await startServer({ folder, headers: { 'X-Test': 'yes' } });
  });

  after(async () => {
    await server.close();
    await rm(parent, { recursive: true, force: true });
  });

  /** Sends the path as it is, where `fetch` would tidy it first. */
  function rawStatus(path: string): Promise<number | undefined> {
    const { hostname, port } = new URL(server.url);
    return new Promise((done, fail) => {
      request({ hostname, port, path }, (response) => {
        response.resume();
        done(response.statusCode);
      })
        .on('error', fail)
        .end();
    });
  }

  it('gives each file the type that browsers require', async () => {
    const expected: Record<string, string> = {
      '': 'text/html; charset=utf-8',
      'a.js': 'text/javascript; charset=utf-8',
      'a.css': 'text/css; charset=utf-8',
      'a.wasm': 'application/wasm',
      'a.json': 'application/json; charset=utf-8',
      'a.webmanifest': 'application/manifest+json; charset=utf-8',
      'a.woff2': 'font/woff2',
    };
    for (const [name, type] of Object.entries(expected)) {
      const response = await fetch(server.url + name);
      assert.deepEqual([response.status, response.headers.get('content-type'), response.headers.get('x-test')], [200, type, 'yes']);
      await response.arrayBuffer();
    }
  });

  it('serves compressed models as they are', async () => {
    const response = await fetch(`${server.url}model.bin.gz`);
    assert.equal(response.headers.get('content-encoding'), null);
    assert.equal(await response.text(), 'content');
  });

  it('finds the index of a folder and adds the missing slash', async () => {
    const response = await fetch(`${server.url}about%20us`);
    assert.deepEqual([await response.text(), response.url], ['about', `${server.url}about%20us/`]);
  });

  it('answers 404 for what is missing and stays inside its folder', async () => {
    for (const path of ['/none.js', '/empty/', '/../secret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '/%', '/a.js/x']) {
      assert.equal(await rawStatus(path), 404, path);
    }
    const refused = await fetch(server.url, { method: 'POST' });
    assert.equal(refused.status, 405);
  });

  it('keeps a list of what was asked for', () => {
    assert.ok(server.requests.includes('/a.wasm'));
  });
});
