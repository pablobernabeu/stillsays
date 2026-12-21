import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  createTranslator,
  TranslateError,
  type LoadProgress,
  type TranslateErrorCode,
  type Translator,
} from '../../src/translate/client.ts';
import { dropEmptyStore, MODEL_CACHE } from '../../src/translate/download.ts';
import { BASE, DOWNLOAD_BYTES, FakeCaches, FakeSite, FakeWorker, LOCK } from './fakes.ts';

let site: FakeSite;
let caches: FakeCaches;

beforeEach(() => {
  site = new FakeSite();
  caches = new FakeCaches();
  FakeWorker.all.length = 0;
});

function translator(withCaches = true): Translator {
  return createTranslator({
    baseUrl: `${BASE}index.html`,
    lock: LOCK,
    tools: { fetch: site.fetch, caches: withCaches ? caches.asStorage() : undefined },
    startWorker: (url) => new FakeWorker(url),
  });
}

async function fails(work: Promise<unknown>, code: TranslateErrorCode): Promise<void> {
  await assert.rejects(work, (error) => {
    assert.ok(error instanceof TranslateError, String(error));
    assert.equal(error.code, code, error.message);
    return true;
  });
}

describe('loading a model', () => {
  it('fetches pinned files from its own site, without redirects', async () => {
    await translator().load('es');
    assert.equal(site.requests.length, 4);
    for (const request of site.requests) assert.match(request, /^https:\/\/stillsays\.test\/app\/(?:models\/es|engine)\/[^?]+\?v=[0-9a-f]{12}$/);
    assert.ok(site.options.every((options) => options.redirect === 'error'));
    assert.equal(FakeWorker.all[0]?.url, `${BASE}translate-worker.js`);
    const start = FakeWorker.all[0]?.received[0];
    assert.ok(start?.type === 'start');
    assert.equal(start.script, `${BASE}engine/bergamot-translator.js`);
    assert.match(new TextDecoder().decode(start.files.model), /^weights weights/);
  });

  it('reports progress in bytes up to the full size', async () => {
    const seen: LoadProgress[] = [];
    await translator().load('es', (progress) => seen.push(progress));
    const loaded = seen.map((progress) => progress.loadedBytes);
    assert.deepEqual(loaded, loaded.toSorted((a, b) => a - b));
    assert.deepEqual(seen[0], { phase: 'download', loadedBytes: 0, totalBytes: DOWNLOAD_BYTES, fromCache: true });
    assert.deepEqual(seen.at(-1), { phase: 'start', loadedBytes: DOWNLOAD_BYTES, totalBytes: DOWNLOAD_BYTES, fromCache: false });
  });

  it('downloads once and then works without a connection', async () => {
    const first = translator();
    assert.equal(await first.isDownloaded('es'), false);
    await first.load('es');
    site.answer = () => Promise.reject(new TypeError('Failed to fetch'));
    const second = translator();
    assert.equal(await second.isDownloaded('es'), true);
    assert.equal(await second.isDownloaded('ur'), false);
    const seen: LoadProgress[] = [];
    await second.load('es', (progress) => seen.push(progress));
    assert.ok(seen.every((progress) => progress.fromCache));
    await second.removeDownloads();
    assert.equal(await second.isDownloaded('es'), false);
  });

  it('stores nothing when asked whether a model is there', async () => {
    assert.equal(await translator().isDownloaded('es'), false);
    assert.deepEqual(await caches.keys(), []);
  });

  it('keeps the model when a page in another tab removes the empty store during the first download', async () => {
    // Every request lets that page look at the store, as it does when it opens.
    site.answer = async (url) => {
      await dropEmptyStore(() => caches.asStorage());
      return FakeSite.normal(url);
    };
    await translator().load('es');
    site.answer = () => Promise.reject(new TypeError('Failed to fetch'));
    assert.equal(await translator().isDownloaded('es'), true);
  });
  it('works where nothing can be stored', async () => {
    await translator(false).load('es');
    caches.full = true;
    await translator().load('es');
  });

  it('does not use a stored file that was damaged', async () => {
    await translator().load('es');
    const store = caches.stores.get(MODEL_CACHE);
    const [url = ''] = store?.keys() ?? [];
    store?.set(url, Uint8Array.of(1, 2, 3));
    site.requests.length = 0;
    await translator().load('es');
    assert.deepEqual(site.requests, [url]);
  });

  it('removes older models and keeps the caches of others', async () => {
    caches.stores.set('stillsays-models-v0', new Map());
    caches.stores.set('page-123', new Map());
    const old = `${BASE}models/es/old.gz?v=0`;
    caches.stores.set(MODEL_CACHE, new Map([[old, new Uint8Array()]]));
    await translator().load('es');
    assert.deepEqual([...caches.stores.keys()].sort(), ['page-123', MODEL_CACHE]);
    assert.equal(caches.stores.get(MODEL_CACHE)?.has(old), false);
    assert.equal(caches.stores.get(MODEL_CACHE)?.size, 4);
  });

  it('accepts files that the server unpacked on the way', async () => {
    site.answer = FakeSite.unpacked;
    await translator().load('es');
  });

  it('tries once more after a wrong file, then refuses it', async () => {
    let answers = 0;
    site.answer = (url) => (++answers === 1 ? new Response('wrong') : FakeSite.normal(url));
    await translator().load('es');
    assert.equal(site.options[1]?.cache, 'reload');

    caches = new FakeCaches();
    site.answer = () => new Response('wrong');
    await fails(translator().load('es'), 'checksum');
    assert.equal(FakeWorker.all.length, 1);
  });

  it('names the reason of a failure', async () => {
    site.answer = () => Promise.reject(new TypeError('Failed to fetch'));
    await fails(translator().load('es'), 'offline');
    site.answer = () => new Response('', { status: 404 });
    await fails(translator().load('es'), 'unavailable');
    await fails(translator().load('so'), 'unsupported');
    await fails(translator().load('constructor'), 'unsupported');
  });

  it('notices a connection lost half way', async () => {
    site.answer = () =>
      new Response(
        new ReadableStream({
          start: (stream) => stream.enqueue(new Uint8Array(10)),
          pull: (stream) => stream.error(new TypeError('network error')),
        }),
      );
    await fails(translator().load('es'), 'offline');
  });

  it('can be cancelled before, during and after the download', async () => {
    await fails(translator().load('es', undefined, AbortSignal.abort()), 'cancelled');

    const during = new AbortController();
    await fails(translator().load('es', ({ loadedBytes }) => loadedBytes > 0 && during.abort(), during.signal), 'cancelled');
    assert.equal(FakeWorker.all.length, 0);

    const starting = new AbortController();
    await fails(translator().load('es', ({ phase }) => phase === 'start' && starting.abort(), starting.signal), 'cancelled');
    assert.ok(FakeWorker.all.every((worker) => worker.terminated));
  });

  it('keeps one model in memory', async () => {
    const one = translator();
    await one.load('es');
    await one.load('es');
    assert.equal(FakeWorker.all.length, 1);
    const superseded = one.load('ur');
    await Promise.all([fails(superseded, 'cancelled'), one.load('es')]);
    assert.deepEqual([one.lang, FakeWorker.all.filter((worker) => !worker.terminated).length], ['es', 1]);
  });

  it('refuses to work for a page with files on another site', () => {
    const place = Object.getOwnPropertyDescriptor(globalThis, 'location');
    Object.defineProperty(globalThis, 'location', { value: { href: 'https://other.test/' }, configurable: true });
    try {
      assert.throws(() => translator(), TypeError);
    } finally {
      if (place) Object.defineProperty(globalThis, 'location', place);
      else Reflect.deleteProperty(globalThis, 'location');
    }
  });
});

describe('an empty store for models', () => {
  it('is removed, as version 0.1.0 left it where it offered a translation', async () => {
    caches.stores.set(MODEL_CACHE, new Map());
    caches.stores.set('stillsays-site-a1b2c3', new Map());
    await dropEmptyStore(() => caches.asStorage());
    assert.deepEqual(await caches.keys(), ['stillsays-site-a1b2c3']);
  });

  it('is not made where there is none, and a store with a model stays', async () => {
    // Opening a store makes it, even for a moment.
    const open = caches.open.bind(caches);
    const opened: string[] = [];
    caches.open = (name) => {
      opened.push(name);
      return open(name);
    };
    await dropEmptyStore(() => caches.asStorage());
    assert.deepEqual(opened, []);
    assert.deepEqual(await caches.keys(), []);
    await translator().load('es');
    await dropEmptyStore(() => caches.asStorage());
    assert.equal(caches.stores.get(MODEL_CACHE)?.size, 4);
  });

  it('does no harm where the browser refuses storage', async () => {
    await dropEmptyStore(() => undefined);
    await dropEmptyStore(() => {
      throw new DOMException('refused', 'SecurityError');
    });
    caches.has = () => Promise.reject(new DOMException('refused', 'SecurityError'));
    await dropEmptyStore(() => caches.asStorage());
  });
});

describe('translating', () => {
  async function ready(): Promise<{ it: Translator; worker: FakeWorker }> {
    const loaded = translator();
    await loaded.load('es');
    return { it: loaded, worker: FakeWorker.all.at(-1) as FakeWorker };
  }

  it('gives one sentence for each sentence, in order', async () => {
    const { it: loaded, worker } = await ready();
    const progress: number[] = [];
    const result = await loaded.translate(['uno', '', '12.5 %', 'www.gov.uk', 'dos', 'uno'], (done) => progress.push(done));
    assert.deepEqual(result, ['UNO', '', '12.5 %', 'www.gov.uk', 'DOS', 'UNO']);
    assert.deepEqual(progress, [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(worker.sentences, ['uno', 'dos']);
  });

  it('cleans what it sends', async () => {
    const { it: loaded, worker } = await ready();
    await loaded.translate(['<b>No</b>\n fu\u00adme \ud800 aquí\u200f', 'a < b > c']);
    assert.deepEqual(worker.sentences, ['No fume aquí', 'a < b > c']);
  });

  it('cuts a very long sentence and joins the parts', async () => {
    const { it: loaded, worker } = await ready();
    const long = 'no venga el lunes, '.repeat(2000).trim();
    const [result] = await loaded.translate([long]);
    assert.equal(result, long.toUpperCase());
    assert.ok(worker.sentences.length > 50);
  });

  it('can be cancelled, and used again afterwards', async () => {
    const { it: loaded } = await ready();
    const stop = new AbortController();
    const work = loaded.translate(['uno', 'dos', 'tres'], (done) => done === 2 && stop.abort(), stop.signal);
    await fails(work, 'cancelled');
    assert.deepEqual(await loaded.translate(['cuatro']), ['CUATRO']);
  });

  it('gives up at once when cancelled in the middle of a sentence', async () => {
    const { it: loaded, worker } = await ready();
    const { reply } = worker;
    worker.reply = () => undefined;
    const stop = new AbortController();
    const work = loaded.translate(['uno'], undefined, stop.signal);
    setTimeout(() => stop.abort(), 20);
    await fails(work, 'cancelled');
    worker.reply = reply;
    worker.onmessage?.({ data: { id: 2, ok: true, text: 'late', memoryBytes: 1 } } as MessageEvent);
    assert.deepEqual(await loaded.translate(['dos']), ['DOS']);
  });

  it('frees the worker when disposed of, and stops waiting work', async () => {
    const { it: loaded, worker } = await ready();
    worker.reply = () => undefined;
    const work = loaded.translate(['uno']);
    loaded.dispose();
    await fails(work, 'cancelled');
    assert.equal(worker.terminated, true);
    assert.equal(loaded.lang, undefined);
    await fails(loaded.translate(['uno']), 'engine');
  });

  it('starts afresh after an error of the engine', async () => {
    const { it: loaded, worker } = await ready();
    worker.reply = ({ id }) => ({ id, ok: false, code: 'no-memory', detail: '' });
    await fails(loaded.translate(['uno']), 'no-memory');
    assert.equal(worker.terminated, true);
    await loaded.load('es');
    assert.deepEqual(await loaded.translate(['uno']), ['UNO']);
  });

  it('reports a worker that fails as a whole', async () => {
    const { it: loaded, worker } = await ready();
    worker.reply = () => undefined;
    const work = loaded.translate(['uno']);
    setImmediate(() => worker.onerror?.({ message: 'Uncaught RangeError: out of memory' } as ErrorEvent));
    await fails(work, 'no-memory');
  });
});
