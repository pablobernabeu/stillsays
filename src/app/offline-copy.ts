/**
 * The copy of the site that works without a connection. It is kept only when
 * the visitor asks for it, on the About page, and removed in the same place.
 * A copy kept on request registers the worker at an address marked with
 * '?kept=1', which GitHub Pages ignores when it serves the file.
 *
 * Version 0.1.0 registered the worker at the bare address on every visit,
 * without asking, and such a copy removes itself. Once the browser has updated
 * the worker, the new script stores nothing and deletes the copy, as
 * src/app/service-worker.ts explains. A page that the old worker does not
 * serve removes the copy with settleCopy below.
 *
 * The translation models are not part of the copy. The translator stores them
 * itself, in caches with another prefix, when somebody asks for a translation.
 */

/** Each build names its cache after its version, behind this prefix. */
export const SITE_CACHE_PREFIX = 'stillsays-site-';
export const WORKER_SCRIPT = 'service-worker.js';
/** What a page sends to a waiting worker to let it take over. Pages of version 0.1.0 send the same. */
export const TAKE_OVER = 'take-over';
/** What a page sends to the worker, with a port for the answer, to have it make its copy again where the copy is missing. */
export const KEEP_WHOLE = 'keep-whole';
/**
 * How long a page waits for its copy, in milliseconds, from the press of the
 * button to the worker's answer that the copy is whole, the install of a new
 * worker included. Installing the worker, or making the copy again, fetches
 * the site's files, under 2 MB. A worker of version 0.1.1 does not know the
 * message and never answers. The newer script on the server replaces such a
 * worker first, unless the page cannot reach it.
 */
export const KEEP_WHOLE_LIMIT = 120_000;

/**
 * The caches of the two builds that version 0.1.0 deployed, on 20 and 21
 * December 2026. A copy kept without asking is in one of them. They are
 * deleted by name, because other sites at the same address share this
 * storage, and listing it would read the names of their caches as well.
 */
export const FIRST_VERSION_CACHES: readonly string[] = ['ef51252b34fe', '8b4cfcc00b04'].map((build) => SITE_CACHE_PREFIX + build);

/** Deleting a cache that does not exist creates nothing. */
export async function dropFirstVersionCaches(caches: Pick<CacheStorage, 'delete'> | undefined): Promise<void> {
  for (const name of FIRST_VERSION_CACHES) await caches?.delete(name);
}

const KEPT_MARK = 'kept';

/** The address at which a copy kept on request registers the worker. */
export const keptScript = (root: string): string => new URL(`${WORKER_SCRIPT}?${KEPT_MARK}=1`, root).href;

/** True for a worker that was registered because the visitor asked for the copy. */
export const isKeptScript = (scriptURL: string): boolean => new URL(scriptURL).searchParams.get(KEPT_MARK) === '1';

type Workers = Pick<ServiceWorkerContainer, 'getRegistration' | 'register'>;

/** Resolves once the time has passed, unless the signal is aborted first. */
export type Wait = (milliseconds: number, signal: AbortSignal) => Promise<void>;

export const wait: Wait = (milliseconds, signal) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, milliseconds);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  });

export interface OfflineTools {
  /** Absent where the browser cannot keep a copy, as in some private windows and on pages without HTTPS. */
  workers?: Workers | undefined;
  caches?: Pick<CacheStorage, 'keys' | 'delete' | 'match'> | undefined;
  /** The folder of the site, which is also the scope of its worker. */
  root: string;
  /** How the page waits for the worker before giving up. It is the browser's clock unless a test gives another. */
  wait?: Wait | undefined;
}

/**
 * What became of a request to keep the copy. With 'timed out', the copy was
 * not kept in time and was removed. With 'removed', it was removed elsewhere
 * while it was being made, as by 'Remove the copy' in another tab.
 */
export type KeepOutcome = 'kept' | 'failed' | 'timed out' | 'removed';

export const canKeepCopy = ({ workers, caches }: OfflineTools): boolean => Boolean(workers && caches);

/**
 * The registration of this site's worker, null if there is none, or undefined
 * if the browser gave no answer. Other sites at the same address, under
 * pablobernabeu.github.io, may have workers of their own, and a worker for the
 * whole address would match this folder as well.
 */
async function lookUp({ workers, root }: OfflineTools): Promise<ServiceWorkerRegistration | null | undefined> {
  if (!workers) return undefined;
  try {
    const registration = await workers.getRegistration(root);
    return registration?.scope === root ? registration : null;
  } catch {
    return undefined;
  }
}

/** The registration of this site's worker, if there is one, whether the copy was kept on request or not. */
export async function findCopy(tools: OfflineTools): Promise<ServiceWorkerRegistration | undefined> {
  return (await lookUp(tools)) ?? undefined;
}

/** The address under which a request is kept. Folders stand for their index page. */
export function keptAddress(address: string): string {
  const url = new URL(address);
  url.search = '';
  url.hash = '';
  if (url.pathname.endsWith('/')) url.pathname += 'index.html';
  return url.href;
}

/**
 * True when a copy of the site's files holds the site's first page, which is
 * how the worker counts its own copy (src/app/service-worker.ts). A
 * registration alone shows no copy. The browser may have stopped the worker
 * while it made its copy, which leaves the cache empty, and the page that
 * asked may have been closed before its limit. The copy of any build counts,
 * since a newer version that waits with its copy takes over once the pages of
 * the older one are closed, but not a cache of version 0.1.0, which a copy
 * kept on request never reads. The page looks without opening any cache,
 * since opening one would make it.
 */
export async function copyIsWhole({ caches, root }: OfflineTools): Promise<boolean> {
  try {
    for (const name of (await caches?.keys()) ?? []) {
      if (!name.startsWith(SITE_CACHE_PREFIX) || FIRST_VERSION_CACHES.includes(name)) continue;
      if ((await caches?.match(keptAddress(root), { cacheName: name })) !== undefined) return true;
    }
  } catch {
    // Where the storage cannot be read, no copy can be relied on.
  }
  return false;
}

/**
 * The copy that the visitor asked for, if there is one. A copy that version
 * 0.1.0 kept without asking is removed instead. Its own worker also removes
 * it, but only after the browser has updated that worker, which happens when
 * the worker serves a page. A page loaded past the worker, as after a reload
 * that bypasses it, has to remove the copy here. The newest worker of the
 * registration decides, since a new visit meets that one.
 *
 * Without any registration, the caches of version 0.1.0 are deleted as well.
 * A worker of that version that still serves an open page opens its cache
 * again, empty, after a page has removed the copy, and nothing else would
 * remove it.
 */
export async function settleCopy(tools: OfflineTools): Promise<ServiceWorkerRegistration | undefined> {
  const registration = await lookUp(tools);
  if (registration === undefined) return undefined;
  if (registration === null) {
    await dropFirstVersionCaches(tools.caches).catch(() => undefined);
    return undefined;
  }
  const newest = registration.installing ?? registration.waiting ?? registration.active;
  // A registration without a worker is one that a page in another tab is making, because the visitor asked for a copy there.
  if (!newest) return undefined;
  if (isKeptScript(newest.scriptURL)) return registration;
  try {
    await registration.unregister();
    await dropFirstVersionCaches(tools.caches);
  } catch {
    // The worker removes the copy itself once the browser has updated it.
  }
  return undefined;
}

/**
 * Removals that a keep leaves to finish after its limit, by the browser's
 * workers. The next keep waits for them within its own limit, so that such a
 * removal cannot take the copy that the next keep makes.
 */
const removals = new WeakMap<object, Promise<void>>();

/**
 * Registers the worker and waits until its copy is complete. A copy that fails
 * half-way, or that is not complete in time, is removed, since it would only
 * take up space, and no page should take it for a copy that works. A worker
 * still making its copy finds it removed, as the worker in
 * src/app/service-worker.ts explains.
 *
 * After 'Remove the copy', a page that the worker still serves keeps the
 * worker alive. Registering again, from that page or another, then takes
 * back the same worker without installing it, so nothing would make its
 * deleted copy again. Nor does the browser look for a newer script, although
 * the server may hold a newer version by then, whose files the old worker
 * cannot copy. The page therefore looks for a newer version itself, and then
 * asks the newest worker to make its copy again if it is missing.
 *
 * The whole of this, the install of a new worker included, has
 * KEEP_WHOLE_LIMIT to finish. The browser unregisters a worker only once an
 * install under way has ended, so where the limit passes during an install,
 * the page does not wait for the removal to finish, but the next request to
 * keep the copy waits for it. A worker cannot see its
 * registration being removed, as by 'Remove the copy' in another tab just
 * after this page registered it again, so the page checks the registration
 * once the worker has answered, and says that the copy was removed if it is
 * gone.
 */
export async function keepCopy(tools: OfflineTools): Promise<KeepOutcome> {
  const clock = new AbortController();
  const ended = (): KeepOutcome => 'timed out';
  // A clock that fails ends the wait as the limit does, so that the page never waits without one.
  const expiry = (tools.wait ?? wait)(KEEP_WHOLE_LIMIT, clock.signal).then(ended, ended);
  const progress = { asked: false };
  const attempt = askForCopy(tools, clock.signal, progress);
  let outcome: KeepOutcome;
  try {
    outcome = await Promise.race([attempt, expiry]);
  } catch {
    outcome = 'failed';
  } finally {
    clock.abort();
  }
  if (outcome === 'kept') return outcome;
  // The removal follows the page's own call to register, which the browser may answer late.
  if (outcome === 'timed out' && !progress.asked) {
    removals.set(
      tools.workers ?? tools,
      attempt
        .catch(() => undefined)
        .then(() => removeCopy(tools))
        .then(() => undefined),
    );
  } else await removeCopy(tools);
  return outcome;
}

/**
 * Registers the worker, looks for a newer version and asks the worker that
 * should hold the copy to make it whole. Once the signal aborts, as at the
 * limit, it goes no further than the step under way.
 */
async function askForCopy(tools: OfflineTools, stop: AbortSignal, progress: { asked: boolean }): Promise<KeepOutcome> {
  await removals.get(tools.workers ?? tools);
  if (stop.aborted) return 'failed';
  const registration = await tools.workers?.register(keptScript(tools.root));
  // Where the server cannot be reached, the worker that the browser took back is asked all the same.
  if (registration && !registration.installing && !stop.aborted) await registration.update().catch(() => undefined);
  const worker = registration && !stop.aborted ? await settled(registration, stop) : null;
  if (!worker || stop.aborted) return 'failed';
  progress.asked = true;
  const answer = await keptWhole(worker, stop);
  const found = await lookUp(tools);
  if (found === null) return 'removed';
  return found === undefined ? 'failed' : answer;
}

/**
 * The new worker, once it has its copy and has taken over, or null if it gave
 * up or once the signal aborts. A worker that waits behind an older copy kept
 * on request also has its copy already. One that waits behind a worker at the
 * bare address is asked to take over at once, since that worker is removing a
 * copy kept without asking and serves its pages from the network. Chrome gives
 * the new worker the same registration while the old one still serves this
 * page, and the new worker would otherwise wait until the page is closed.
 */
function settled(registration: ServiceWorkerRegistration, stop: AbortSignal): Promise<ServiceWorker | null> {
  const worker = registration.installing ?? registration.waiting ?? registration.active;
  return new Promise((resolve) => {
    const end = (found: ServiceWorker | null): void => {
      worker?.removeEventListener('statechange', look);
      resolve(found);
    };
    const look = (): void => {
      const older = registration.active;
      if (!worker || worker.state === 'redundant') end(null);
      else if (worker.state === 'activated') end(worker);
      else if (worker.state === 'installed' && older) {
        if (isKeptScript(older.scriptURL)) end(worker);
        else worker.postMessage(TAKE_OVER);
      }
    };
    worker?.addEventListener('statechange', look);
    stop.addEventListener('abort', () => end(null), { once: true });
    look();
  });
}

/**
 * Asks the worker to make its copy again if the copy is missing, and waits for
 * its answer. The wait ends when the signal aborts, as at the limit, and a
 * later answer then goes nowhere. A worker that never answers, such as one
 * that the browser stopped, would otherwise leave both buttons waiting until
 * the page is closed.
 */
function keptWhole(worker: ServiceWorker, stop: AbortSignal): Promise<KeepOutcome> {
  const channel = new MessageChannel();
  return new Promise((resolve) => {
    const end = (outcome: KeepOutcome): void => {
      channel.port1.close();
      resolve(outcome);
    };
    channel.port1.onmessage = ({ data }) => end(data === true ? 'kept' : 'failed');
    stop.addEventListener('abort', () => end('failed'), { once: true });
    try {
      worker.postMessage(KEEP_WHOLE, [channel.port2]);
    } catch {
      end('failed');
    }
  });
}

/**
 * Unregisters the worker and deletes every copy of the site, also the copies
 * of earlier builds, whether the copy was kept on request or not. The
 * translation models are left alone. A page that the worker already serves
 * stays with it until the page is closed, and the worker then fetches
 * everything from the network. Where the browser refuses to unregister the
 * worker, the copies go all the same, so that the worker fetches every page
 * from the network, and the page says that the copy could not be removed.
 * Returns false if any part failed.
 */
export async function removeCopy(tools: OfflineTools): Promise<boolean> {
  let whole = true;
  try {
    // The browser finishes an update that is under way before it unregisters, so no new copy can follow.
    await (await findCopy(tools))?.unregister();
  } catch {
    whole = false;
  }
  try {
    await dropSiteCaches(tools);
  } catch {
    whole = false;
  }
  return whole;
}

/** Deletes every copy of the site's files. The caches of the translation models have another prefix. */
async function dropSiteCaches({ caches }: OfflineTools): Promise<void> {
  for (const name of (await caches?.keys()) ?? []) {
    if (name.startsWith(SITE_CACHE_PREFIX)) await caches?.delete(name);
  }
}
