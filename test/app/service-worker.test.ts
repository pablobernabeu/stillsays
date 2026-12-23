import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { before, describe, test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { copyIsWhole, FIRST_VERSION_CACHES, KEEP_WHOLE, SITE_CACHE_PREFIX, TAKE_OVER, type OfflineTools } from '../../src/app/offline-copy.ts';

const ROOT = 'https://example.test/stillsays/';
const VERSION = 'a1b2c3d4e5f6';
const CACHE = `${SITE_CACHE_PREFIX}${VERSION}`;
const FILES = ['index.html', 'about.html', 'main.js', 'css/site.css', 'service-worker.js'];

type Stores = Map<string, Map<string, string>>;

interface Server {
  version: string;
  /** Makes every file but the list fail, as a lost connection does half-way. */
  failing?: boolean;
  /** What happens to the caches while the worker fetches the list of files, as when a page removes the copy. */
  duringList?: (stores: Stores) => void;
  /** What happens to the caches just before the worker stores the files. */
  duringFiles?: (stores: Stores) => void;
}

/** The worker bundled into one script, as the build bundles it, with the version that the build stamps into it. */
let script = '';
before(async () => {
  const { outputFiles } = await build({
    absWorkingDir: fileURLToPath(new URL('../../', import.meta.url)),
    entryPoints: ['src/app/service-worker.ts'],
    bundle: true,
    format: 'iife',
    write: false,
    logLevel: 'silent',
  });
  script = outputFiles[0]!.text.replaceAll('__BUILD_VERSION__', VERSION);
});

/**
 * A worker's global scope with caches in memory, at the marked address or at
 * the bare one, and a server that holds the list of the build.
 */
function runWorker(address: 'kept' | 'bare', server: Server = { version: VERSION }) {
  const listeners: Record<string, (event: object) => void> = {};
  const stores = new Map<string, Map<string, string>>([
    [FIRST_VERSION_CACHES[0]!, new Map()],
    ['stillsays-models-v1', new Map([['models/x', 'kept']])],
    ['other-site-v2', new Map()],
  ]);
  const calls = { claimed: 0, skipped: 0, unregistered: 0, listed: 0, fetched: [] as string[] };
  const storage = {
    // A deleted cache keeps taking files, as in the browser, but no name leads to it any more.
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, string>();
      stores.set(name, store);
      return {
        addAll: async (requests: Request[]) => {
          calls.fetched.push(...requests.map(({ url }) => url));
          if (server.failing) throw new TypeError('Failed to fetch');
          server.duringFiles?.(stores);
          requests.forEach(({ url }) => store.set(url, `kept: ${url}`));
        },
      };
    },
    keys: async () => {
      calls.listed += 1;
      return [...stores.keys()];
    },
    has: async (name: string) => stores.has(name),
    delete: async (name: string) => stores.delete(name),
    match: async (url: string, { cacheName }: { cacheName: string }) => {
      const kept = stores.get(cacheName)?.get(url);
      return kept === undefined ? undefined : new Response(kept);
    },
  };
  const sandbox = {
    URL,
    Request,
    Response,
    location: { href: `${ROOT}service-worker.js${address === 'kept' ? '?kept=1' : ''}` },
    registration: { scope: ROOT, unregister: async () => ((calls.unregistered += 1), true) },
    addEventListener: (type: string, listener: (event: object) => void) => (listeners[type] = listener),
    clients: { claim: async () => void (calls.claimed += 1) },
    skipWaiting: async () => void (calls.skipped += 1),
    fetch: async (input: Request | URL | string) => {
      const url = input instanceof Request ? input.url : String(input);
      calls.fetched.push(url);
      if (url.endsWith('build.json')) server.duringList?.(stores);
      return new Response(url.endsWith('build.json') ? JSON.stringify({ version: server.version, files: FILES }) : `network: ${url}`);
    },
    caches: storage,
  };
  runInNewContext(script, sandbox);
  /** Sends an event with waitUntil, and waits for the work that it started. */
  const send = async (type: string, fields: object = {}): Promise<void> => {
    let work: Promise<unknown> = Promise.resolve();
    listeners[type]?.({ ...fields, waitUntil: (promise: Promise<unknown>) => (work = promise) });
    await work;
  };
  /** Asks the worker to make its copy again, as a page does, and returns what it answered. */
  const ask = async (): Promise<unknown[]> => {
    const answers: unknown[] = [];
    await send('message', { data: KEEP_WHOLE, ports: [{ postMessage: (value: unknown) => answers.push(value) }] });
    return answers;
  };
  return { send, ask, stores, calls, storage, listeners };
}

/** Every file of the build but the worker itself, which the browser keeps. */
const copied = (): string[] => FILES.filter((file) => file !== 'service-worker.js').map((file) => new URL(file, ROOT).href);

/** Deletes every copy of the site, as 'Remove the copy' does. */
const removeCopies = (stores: Stores): void => {
  for (const name of [...stores.keys()]) if (name.startsWith(SITE_CACHE_PREFIX)) stores.delete(name);
};

describe('the service worker at the marked address', () => {
  test('keeps every file of the build but itself, in a cache named after its build', async () => {
    const { send, stores } = runWorker('kept');
    await send('install');
    assert.deepEqual([...(stores.get(CACHE)?.keys() ?? [])], copied());
  });

  test('makes its copy again when a page asks and the copy is missing, and answers whether the copy is whole', async () => {
    const worker = runWorker('kept');
    await worker.send('install');
    worker.calls.fetched.length = 0;
    assert.deepEqual(await worker.ask(), [true]);
    assert.deepEqual(worker.calls.fetched, [], 'a copy that is there is not fetched again');
    // As after 'Remove the copy' from a page that the worker still serves.
    worker.stores.delete(CACHE);
    assert.deepEqual(await worker.ask(), [true]);
    assert.deepEqual([...(worker.stores.get(CACHE)?.keys() ?? [])], copied());
    assert.ok(worker.stores.has('stillsays-models-v1'));
  });

  test('leaves no empty cache where it cannot make its copy again, while the server holds another version or the connection fails', async () => {
    for (const server of [{ version: 'ffffffffffff' }, { version: VERSION, failing: true }]) {
      const worker = runWorker('kept', server);
      assert.deepEqual(await worker.ask(), [false]);
      assert.equal(worker.stores.has(CACHE), false);
      assert.deepEqual([...worker.stores.keys()], [FIRST_VERSION_CACHES[0], 'stillsays-models-v1', 'other-site-v2']);
    }
  });

  test('keeps its first page where a page looks for it, so that a page counts the copy as kept only while it is there', async () => {
    const worker = runWorker('kept');
    await worker.send('install');
    const page = { caches: worker.storage as unknown as OfflineTools['caches'], root: ROOT };
    assert.equal(await copyIsWhole(page), true);
    // What the browser leaves when it stops the worker during a copy: the cache, empty.
    worker.stores.set(CACHE, new Map());
    assert.equal(await copyIsWhole(page), false);
    worker.stores.delete(CACHE);
    assert.equal(await copyIsWhole(page), false);
    // Looking makes no cache.
    assert.equal(worker.stores.has(CACHE), false);
  });

  test('makes its copy again where the browser left it empty or without its first page, as when it stopped the worker during a copy', async () => {
    for (const left of [[], [`${ROOT}about.html`]]) {
      const worker = runWorker('kept');
      worker.stores.set(CACHE, new Map(left.map((url) => [url, `kept: ${url}`])));
      assert.deepEqual(await worker.ask(), [true], `${left.length} files left`);
      assert.deepEqual([...(worker.stores.get(CACHE)?.keys() ?? [])].sort(), copied().sort(), `${left.length} files left`);
    }
  });

  test('keeps no copy where the page removes it while the worker fetches the list or stores the files, and answers that it has none', async () => {
    // The page removes the copy once it stops waiting for the answer, and a page in another tab may remove it at any time.
    for (const server of [{ version: VERSION, duringList: removeCopies }, { version: VERSION, duringFiles: removeCopies }]) {
      const worker = runWorker('kept', server);
      const moment = 'duringList' in server ? 'list' : 'files';
      assert.deepEqual(await worker.ask(), [false], moment);
      assert.equal(worker.stores.has(CACHE), false, moment);
      assert.equal(worker.calls.skipped, 0, moment);
    }
  });

  test("answers even where the browser's storage fails, so that the page does not wait in vain", async () => {
    const worker = runWorker('kept');
    const refuse = (): Promise<never> => Promise.reject(new DOMException('refused', 'UnknownError'));
    worker.storage.has = refuse;
    worker.storage.match = refuse;
    assert.deepEqual(await worker.ask(), [false]);
  });

  test('takes over only when a page asks it to, and ignores a request without a port for the answer', async () => {
    const { send, calls, stores } = runWorker('kept');
    await send('message', { data: 'something else', ports: [] });
    await send('message', { data: KEEP_WHOLE, ports: [] });
    assert.equal(calls.skipped, 0);
    assert.deepEqual(calls.fetched, []);
    assert.equal(stores.has(CACHE), false);
    await send('message', { data: TAKE_OVER, ports: [] });
    assert.equal(calls.skipped, 1);
  });

  test('takes over once its copy is whole where no older version has a copy left, since that version fetches every file from the server', async () => {
    const worker = runWorker('kept');
    // The cache of version 0.1.0 among the stores is no copy that a worker of a later version reads.
    assert.deepEqual(await worker.ask(), [true]);
    assert.equal(worker.calls.skipped, 1);
  });

  test('waits behind an older version that still has its copy, so that its open pages do not mix two versions', async () => {
    const worker = runWorker('kept');
    worker.stores.set(`${SITE_CACHE_PREFIX}0123456789ab`, new Map());
    assert.deepEqual(await worker.ask(), [true]);
    assert.equal(worker.calls.skipped, 0);
  });

  test('says that its copy is whole, and waits, where the storage cannot be listed', async () => {
    const worker = runWorker('kept');
    await worker.send('install');
    worker.storage.keys = () => Promise.reject(new DOMException('refused', 'UnknownError'));
    assert.deepEqual(await worker.ask(), [true]);
    assert.equal(worker.calls.skipped, 0);
  });
});

describe('the service worker at the bare address, which version 0.1.0 used', () => {
  test('answers that it keeps no copy, and stores nothing', async () => {
    const { ask, stores, calls, listeners } = runWorker('bare');
    assert.deepEqual(await ask(), [false]);
    assert.equal(stores.has(CACHE), false);
    assert.deepEqual(calls.fetched, []);
    assert.equal(calls.skipped, 0);
    // Without these, the browser stores nothing on installing it and sends every request to the network.
    assert.deepEqual(Object.keys(listeners).sort(), ['activate', 'message']);
  });

  test('once active, deletes the caches of version 0.1.0 by name and unregisters, and leaves the models and other sites alone', async () => {
    const { send, stores, calls } = runWorker('bare');
    await send('activate');
    assert.deepEqual([...stores.keys()], ['stillsays-models-v1', 'other-site-v2']);
    assert.equal(calls.unregistered, 1);
    assert.equal(calls.listed, 0);
  });
});
