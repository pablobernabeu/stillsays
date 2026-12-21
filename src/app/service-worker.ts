/**
 * Keeps a copy of the site so that it works without a connection. The page
 * registers this worker only when the visitor asks for the copy, at an
 * address marked as src/app/offline-copy.ts explains. Each build has its own
 * cache, and a new version waits until every open page is closed or the
 * visitor asks for it, so that a page never mixes two versions.
 *
 * Version 0.1.0 registered the worker at the bare address on every visit,
 * without asking. When the browser updates such a worker, this script finds
 * itself at that address and removes the copy instead. It stores nothing and
 * answers no request, so that pages come from the network. Like any new
 * version, it waits until the pages of version 0.1.0 that the old worker
 * serves are closed, or until one of them asks it to take over. Taking over
 * sooner would leave such a page to load files of the current version. Once
 * active, the worker deletes the caches of version 0.1.0 and unregisters. It
 * never reloads a page, since an open page may hold texts that the visitor
 * entered.
 *
 * The translation models are left alone: the translator stores them itself,
 * in caches with another prefix, and checks them before use.
 */

import { dropFirstVersionCaches, isKeptScript, SITE_CACHE_PREFIX as PREFIX, TAKE_OVER, WORKER_SCRIPT } from './offline-copy.ts';

const VERSION = '__BUILD_VERSION__';
const CACHE = PREFIX + VERSION;

/** The global scope has the type of a window here, since the project checks pages and workers together. */
const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const root = new URL(worker.registration.scope);
/** The address of a worker is that of its script, with the mark if the visitor asked for the copy. */
const kept = isKeptScript(worker.location.href);

async function keepCopy(): Promise<void> {
  const list = await fetch(new URL('build.json', root), { cache: 'no-store' });
  const build = (await list.json()) as { version: string; files: string[] };
  // During a deployment, the server can still hold half of the old version.
  if (build.version !== VERSION) throw new Error('the site is being updated');
  const files = build.files.filter((file) => file !== WORKER_SCRIPT);
  const cache = await caches.open(CACHE);
  await cache.addAll(files.map((file) => new Request(new URL(file, root), { cache: 'reload' })));
}

async function dropOldCopies(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
  await worker.clients.claim();
}

/** Removes a copy that was kept without asking. The caches of version 0.1.0 go first, and then the worker itself. */
async function removeCopy(): Promise<void> {
  await dropFirstVersionCaches(caches);
  await worker.registration.unregister();
}

/** The address under which a request is kept. Folders stand for their index page. */
function keptAddress(request: Request): string {
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if (url.pathname.endsWith('/')) url.pathname += 'index.html';
  return url.href;
}

/**
 * Looks in the cache without opening it, since opening it would create an
 * empty cache again if the visitor removed the copy from a page that this
 * worker still serves.
 */
async function answer(request: Request): Promise<Response> {
  return (await caches.match(keptAddress(request), { cacheName: CACHE })) ?? fetch(request);
}

/** Models and the engine are stored by the translator, and build.json tells one version from another. */
function isOurs(request: Request): boolean {
  if (request.method !== 'GET' || !request.url.startsWith(root.href)) return false;
  const path = request.url.slice(root.href.length);
  return !/^models\/|\.wasm(?:\?|$)|^build\.json/.test(path);
}

worker.addEventListener('message', ({ data }) => {
  if (data === TAKE_OVER) void worker.skipWaiting();
});
// Browsers decide which events a worker handles when its script first runs, so the choice is made here.
if (kept) {
  worker.addEventListener('install', (event) => event.waitUntil(keepCopy()));
  worker.addEventListener('activate', (event) => event.waitUntil(dropOldCopies()));
  worker.addEventListener('fetch', (event) => {
    if (isOurs(event.request)) event.respondWith(answer(event.request));
  });
} else {
  // Without a handler for requests, the browser sends every request to the network.
  worker.addEventListener('activate', (event) => event.waitUntil(removeCopy()));
}
