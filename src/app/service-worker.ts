/**
 * Keeps a copy of the site so that it works without a connection. The page
 * registers this worker only when the visitor asks for the copy, at an
 * address marked as src/app/offline-copy.ts explains. Each build has its own
 * cache, and a new version waits until every open page is closed or the
 * visitor asks for it, so that a page never mixes two versions. It waits
 * only while the older version still has its copy, as keepWhole explains.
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

import { dropFirstVersionCaches, FIRST_VERSION_CACHES, isKeptScript, KEEP_WHOLE, keptAddress, SITE_CACHE_PREFIX as PREFIX, TAKE_OVER, WORKER_SCRIPT } from './offline-copy.ts';

const VERSION = '__BUILD_VERSION__';
const CACHE = PREFIX + VERSION;

/** The global scope has the type of a window here, since the project checks pages and workers together. */
const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const root = new URL(worker.registration.scope);
/** The address of a worker is that of its script, with the mark if the visitor asked for the copy. */
const kept = isKeptScript(worker.location.href);

/** Stores every file that build.json lists but the worker itself, in the cache given or else in the cache of this build, which is then made. */
async function keepCopy(opened?: Cache): Promise<void> {
  const list = await fetch(new URL('build.json', root), { cache: 'no-store' });
  const build = (await list.json()) as { version: string; files: string[] };
  // During a deployment, the server can still hold half of the old version.
  if (build.version !== VERSION) throw new Error('the site is being updated');
  const files = build.files.filter((file) => file !== WORKER_SCRIPT);
  const cache = opened ?? (await caches.open(CACHE));
  await cache.addAll(files.map((file) => new Request(new URL(file, root), { cache: 'reload' })));
}

/**
 * True when the copy of this build is kept, which its first page shows.
 * `cache.addAll` stores every file or none. An empty cache is what a copy
 * leaves when the browser stops the worker before its files are stored,
 * since the cache is made first. The worker looks without opening the cache,
 * so that looking never makes it. A page counts a copy as kept in the same
 * way (copyIsWhole in src/app/offline-copy.ts).
 */
async function copyKept(): Promise<boolean> {
  return (await caches.match(keptAddress(root.href), { cacheName: CACHE })) !== undefined;
}

/**
 * Makes the copy again where it is missing or empty, and says whether the
 * copy is whole. It is missing when the visitor removed the copy while a page
 * that this worker serves stayed open, and then asked for it again, since the
 * browser takes this worker back without installing it. It is empty when the
 * browser stopped the worker during a copy. A copy that cannot be made again
 * leaves no empty cache behind.
 *
 * The page may stop waiting and remove the copy while the files are fetched,
 * and so may a page in another tab. The cache is therefore made before
 * anything is fetched, so that a removal from then on deletes it. The files
 * stored after that go into a cache that no name leads to, which the browser
 * discards, and the worker then finds its copy missing. The page checks for
 * itself that the worker's registration still stands, since a worker cannot
 * see that. A request that reaches the worker only after the page has stopped
 * waiting and removed the copy, more than two minutes late, still makes a
 * whole copy, which no worker serves. The next request to keep the copy makes
 * it the copy again or deletes it, and 'Remove the copy', in a tab that still
 * offers it, deletes it.
 *
 * A worker that waits behind an older version takes over once its own copy is
 * whole, if the older version has no copy left. Having no copy, the older
 * worker fetches every file from the server, which already holds this
 * version. After the take-over, the open pages therefore get the same files
 * as before, now from this copy, and they open without a connection again.
 * Otherwise, they would need one until all of them were closed. Asking to
 * take over changes nothing for a worker that is active.
 */
async function keepWhole(): Promise<boolean> {
  if (!(await copyKept())) {
    try {
      await keepCopy(await caches.open(CACHE));
    } catch {
      await caches.delete(CACHE).catch(() => false);
      return false;
    }
    if (!(await copyKept())) return false;
  }
  // Where the storage cannot be listed, the older copy may still be there.
  if (!(await olderCopyKept().catch(() => true))) await worker.skipWaiting();
  return true;
}

/** True while the copy of another build is kept. The caches of version 0.1.0 do not count, since a worker that keeps a copy on request never reads them. */
async function olderCopyKept(): Promise<boolean> {
  const names = await caches.keys();
  return names.some((name) => name.startsWith(PREFIX) && name !== CACHE && !FIRST_VERSION_CACHES.includes(name));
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

/**
 * Looks in the cache without opening it, since opening it would create an
 * empty cache again if the visitor removed the copy from a page that this
 * worker still serves.
 */
async function answer(request: Request): Promise<Response> {
  return (await caches.match(keptAddress(request.url), { cacheName: CACHE })) ?? fetch(request);
}

/** Models and the engine are stored by the translator, and build.json tells one version from another. */
function isOurs(request: Request): boolean {
  if (request.method !== 'GET' || !request.url.startsWith(root.href)) return false;
  const path = request.url.slice(root.href.length);
  return !/^models\/|\.wasm(?:\?|$)|^build\.json/.test(path);
}

worker.addEventListener('message', (event) => {
  const [port] = event.ports;
  if (event.data === TAKE_OVER) void worker.skipWaiting();
  // The page waits for the answer, so the worker answers even where the browser's storage fails. A request without a port for the answer is ignored, and a worker at the bare address keeps no copy.
  else if (event.data === KEEP_WHOLE && port) event.waitUntil((kept ? keepWhole() : Promise.resolve(false)).catch(() => false).then((whole) => port.postMessage(whole)));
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
