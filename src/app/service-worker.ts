/**
 * Keeps a copy of the site so that it works without a connection. Each build
 * has its own cache, and a new version waits until every open page is closed
 * or the user asks for it, so that a page never mixes two versions.
 *
 * The translation models are left alone: the translator stores them itself,
 * in caches with another prefix, and checks them before use.
 */

const VERSION = '__BUILD_VERSION__';
const PREFIX = 'stillsays-site-';
const CACHE = PREFIX + VERSION;

/** The global scope has the type of a window here, since the project checks pages and workers together. */
const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const root = new URL(worker.registration.scope);

async function keepCopy(): Promise<void> {
  const list = await fetch(new URL('build.json', root), { cache: 'no-store' });
  const build = (await list.json()) as { version: string; files: string[] };
  // During a deployment the server can still hold half of the old version.
  if (build.version !== VERSION) throw new Error('the site is being updated');
  const files = build.files.filter((file) => file !== 'service-worker.js');
  const cache = await caches.open(CACHE);
  await cache.addAll(files.map((file) => new Request(new URL(file, root), { cache: 'reload' })));
}

async function dropOldCopies(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
  await worker.clients.claim();
}

/** The address under which a request is kept. Folders stand for their index page. */
function keptAddress(request: Request): string {
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if (url.pathname.endsWith('/')) url.pathname += 'index.html';
  return url.href;
}

async function answer(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  return (await cache.match(keptAddress(request))) ?? fetch(request);
}

/** Models and the engine are stored by the translator, and build.json tells one version from another. */
function isOurs(request: Request): boolean {
  if (request.method !== 'GET' || !request.url.startsWith(root.href)) return false;
  const path = request.url.slice(root.href.length);
  return !/^models\/|\.wasm(?:\?|$)|^build\.json/.test(path);
}

worker.addEventListener('install', (event) => event.waitUntil(keepCopy()));
worker.addEventListener('activate', (event) => event.waitUntil(dropOldCopies()));
worker.addEventListener('message', ({ data }) => {
  if (data === 'take-over') void worker.skipWaiting();
});
worker.addEventListener('fetch', (event) => {
  if (isOurs(event.request)) event.respondWith(answer(event.request));
});
