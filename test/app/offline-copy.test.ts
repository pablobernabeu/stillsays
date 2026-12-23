import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import {
  canKeepCopy,
  findCopy,
  FIRST_VERSION_CACHES,
  isKeptScript,
  KEEP_WHOLE,
  KEEP_WHOLE_LIMIT,
  keepCopy,
  keptScript,
  removeCopy,
  settleCopy,
  TAKE_OVER,
  wait,
  type OfflineTools,
  type Wait,
} from '../../src/app/offline-copy.ts';
import { watchOfflineCopy } from '../../src/app/site.ts';

const ROOT = 'https://example.test/stillsays/';
const KEPT = `${ROOT}service-worker.js?kept=1`;
/** The address at which version 0.1.0 registered the worker on every visit. */
const BARE = `${ROOT}service-worker.js`;
/** The cache of the second build that version 0.1.0 deployed. */
const OLD_CACHE = FIRST_VERSION_CACHES[1]!;

class FakeWorker extends EventTarget {
  state: ServiceWorkerState = 'installing';
  readonly scriptURL: string;
  /** What a waiting worker does when a page asks it to take over. */
  takeOver?: () => void;
  /** The cache of the worker's copy, which the worker makes again when a page asks and the copy is missing. */
  readonly cacheName: string;
  caches: FakeCaches | null = null;
  /** False where the worker cannot make its copy again, as without a connection. */
  refills = true;
  /** False for a worker that never answers, such as one of version 0.1.1. */
  answers = true;
  /** How often a page asked the worker to make its copy again. */
  asked = 0;

  constructor(scriptURL: string, cacheName = 'stillsays-site-new') {
    super();
    this.scriptURL = scriptURL;
    this.cacheName = cacheName;
  }

  become(state: ServiceWorkerState): void {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }

  postMessage(data: unknown, transfer: Transferable[] = []): void {
    if (data === TAKE_OVER) this.takeOver?.();
    if (data !== KEEP_WHOLE) return;
    this.asked += 1;
    const { caches, cacheName } = this;
    if (caches !== null && !caches.names.has(cacheName) && this.refills) caches.names.add(cacheName);
    if (this.answers) (transfer[0] as MessagePort).postMessage(caches === null || caches.names.has(cacheName));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;
  unregistered = false;
  /** How often the page asked the browser to look for a new version. */
  updates = 0;
  /** What the browser does when it looks, such as installing a newer script that the server holds. */
  onUpdate?: () => void;
  /** The events that the page listens for. */
  readonly listened: string[] = [];
  readonly scope: string;

  constructor(scope: string) {
    super();
    this.scope = scope;
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: AddEventListenerOptions | boolean): void {
    this.listened.push(type);
    super.addEventListener(type, listener, options);
  }

  async unregister(): Promise<boolean> {
    this.unregistered = true;
    return true;
  }

  async update(): Promise<void> {
    this.updates += 1;
    this.onUpdate?.();
  }
}

/**
 * Registers like a browser: the worker installs, stores its files and takes
 * over, or gives up half-way and leaves an empty cache behind.
 */
class FakeWorkers {
  readonly registrations: FakeRegistration[] = [];
  readonly scripts: string[] = [];
  readonly caches: FakeCaches;
  readonly outcome: 'activated' | 'redundant' | 'refused';
  /** The worker that serves the page, which the page reads before it offers a new version. */
  readonly controller = null;
  /**
   * True where the server holds the script that the newest worker runs, so
   * that registering again starts no new worker and returns the registration
   * as it is, as browsers do.
   */
  unchanged = false;

  constructor(caches: FakeCaches, outcome: FakeWorkers['outcome'] = 'activated') {
    this.caches = caches;
    this.outcome = outcome;
  }

  async getRegistration(url = ''): Promise<FakeRegistration | undefined> {
    const matching = this.registrations.filter(({ scope, unregistered }) => !unregistered && url.startsWith(scope));
    return matching.sort((a, b) => b.scope.length - a.scope.length)[0];
  }

  async register(script: string | URL): Promise<FakeRegistration> {
    if (this.outcome === 'refused') throw new DOMException('refused', 'SecurityError');
    this.scripts.push(String(script));
    const scope = new URL('./', script).href;
    // Chrome takes back a registration that is being removed while a page that its worker serves is open.
    const kept = this.registrations.find((registration) => registration.scope === scope);
    if (kept) kept.unregistered = false;
    if (kept && this.unchanged && (kept.waiting ?? kept.active)?.scriptURL === String(script)) return kept;
    const registration = kept ?? new FakeRegistration(scope);
    if (!kept) this.registrations.push(registration);
    this.install(registration, String(script));
    return registration;
  }

  /** Starts a new worker in the registration, as the browser does for a script at another address or a newer one. */
  install(registration: FakeRegistration, script: string): void {
    const worker = new FakeWorker(script);
    worker.caches = this.caches;
    registration.installing = worker;
    const activate = (): void => {
      registration.waiting = null;
      registration.active = worker;
      worker.become('activating');
      worker.become('activated');
    };
    setTimeout(() => {
      this.caches.names.add('stillsays-site-new');
      registration.installing = null;
      if (this.outcome === 'redundant') {
        this.registrations.splice(this.registrations.indexOf(registration), 1);
        return worker.become('redundant');
      }
      // A worker that finds an older one waits until a page asks it to take over.
      if (registration.active) {
        registration.waiting = worker;
        worker.takeOver = () => setTimeout(activate, 1);
        return worker.become('installed');
      }
      worker.become('installed');
      activate();
    }, 5);
  }

  /** A registration that already exists, with an active worker and perhaps a newer one that waits. */
  add(scope: string, script = KEPT, waiting?: string): FakeRegistration {
    const registration = new FakeRegistration(scope);
    registration.active = new FakeWorker(script, 'stillsays-site-a1b2c3');
    registration.active.state = 'activated';
    registration.active.caches = this.caches;
    if (waiting) {
      registration.waiting = new FakeWorker(waiting);
      registration.waiting.state = 'installed';
      registration.waiting.caches = this.caches;
    }
    this.registrations.push(registration);
    return registration;
  }
}

class FakeCaches {
  readonly names = new Set<string>();
  /** How often the storage was listed, which reads the names of other sites' caches too. */
  listed = 0;

  async keys(): Promise<string[]> {
    this.listed += 1;
    return [...this.names];
  }

  async delete(name: string): Promise<boolean> {
    return this.names.delete(name);
  }
}

function browser(outcome?: FakeWorkers['outcome']): { tools: OfflineTools; workers: FakeWorkers; caches: FakeCaches } {
  const caches = new FakeCaches();
  const workers = new FakeWorkers(caches, outcome);
  const tools = { workers: workers as unknown as OfflineTools['workers'], caches, root: ROOT };
  return { tools, workers, caches };
}

describe('the copy for use without a connection', () => {
  test('is offered only where the browser has workers and caches', () => {
    const { tools } = browser();
    assert.equal(canKeepCopy(tools), true);
    assert.equal(canKeepCopy({ ...tools, workers: undefined }), false);
    assert.equal(canKeepCopy({ ...tools, caches: undefined }), false);
  });

  test('is marked in the address of its worker when the visitor asks for it, and only then', () => {
    assert.equal(keptScript(ROOT), KEPT);
    assert.equal(isKeptScript(KEPT), true);
    assert.equal(isKeptScript(BARE), false);
    assert.equal(isKeptScript(`${ROOT}service-worker.js?kept=0`), false);
  });

  test('is found only where this site registered its worker, and not through a worker of another site', async () => {
    const { tools, workers } = browser();
    assert.equal(await findCopy(tools), undefined);
    workers.add('https://example.test/');
    assert.equal(await findCopy(tools), undefined);
    const ours = workers.add(ROOT);
    assert.equal(await findCopy(tools), ours);
    assert.equal(await findCopy({ ...tools, workers: undefined }), undefined);
  });

  test('is kept once the worker has its files and has taken over, at the marked address', async () => {
    const { tools, workers, caches } = browser();
    assert.equal(await keepCopy(tools), 'kept');
    assert.deepEqual(workers.scripts, [KEPT]);
    assert.equal((await findCopy(tools))?.active?.state, 'activated');
    // The worker was installed from the server's script just now.
    assert.equal(workers.registrations[0]?.updates, 0);
    assert.deepEqual([...caches.names], ['stillsays-site-new']);
  });

  test('takes over at once from a worker that is removing a copy kept without asking', async () => {
    const { tools, workers, caches } = browser();
    const old = workers.add(ROOT, BARE);
    await settleCopy(tools);
    assert.equal(old.unregistered, true);
    assert.equal(await keepCopy(tools), 'kept');
    assert.equal(old.unregistered, false);
    assert.equal(old.active?.scriptURL, KEPT);
    assert.equal(old.active?.state, 'activated');
    assert.equal(old.waiting, null);
    assert.deepEqual([...caches.names], ['stillsays-site-new']);
  });

  test('waits behind an older copy kept on request, since its pages must not mix two versions', async () => {
    const { tools, workers } = browser();
    const ours = workers.add(ROOT, KEPT);
    assert.equal(await keepCopy(tools), 'kept');
    assert.equal(ours.waiting?.state, 'installed');
    assert.equal(ours.active?.scriptURL, KEPT);
    assert.notEqual(ours.active, ours.waiting);
  });

  test('that fails half-way leaves nothing behind, and the models stay', async () => {
    const { tools, workers, caches } = browser('redundant');
    caches.names.add('stillsays-models-v1');
    assert.equal(await keepCopy(tools), 'failed');
    assert.equal(await findCopy(tools), undefined);
    assert.equal(workers.registrations.length, 0);
    assert.deepEqual([...caches.names], ['stillsays-models-v1']);
  });

  test('is made again when the visitor asks for it after removing it, from a page that the worker still serves', async () => {
    const { tools, workers, caches } = browser();
    const ours = workers.add(ROOT, KEPT);
    caches.names.add('stillsays-site-a1b2c3');
    // The open page keeps the worker alive, and the server holds the same script, so registering again installs nothing.
    workers.unchanged = true;
    assert.equal(await removeCopy(tools), true);
    assert.deepEqual([...caches.names], []);
    assert.equal(await keepCopy(tools), 'kept');
    assert.equal(await findCopy(tools), ours);
    assert.equal(ours.updates, 1);
    assert.equal(ours.active?.asked, 1);
    assert.equal(ours.installing, null);
    assert.deepEqual([...caches.names], ['stillsays-site-a1b2c3']);
  });

  test('is made by the newer version where the server holds one, since a worker that the browser takes back keeps its old script', async () => {
    const { tools, workers, caches } = browser();
    const ours = workers.add(ROOT, KEPT);
    caches.names.add('stillsays-site-a1b2c3');
    workers.unchanged = true;
    assert.equal(await removeCopy(tools), true);
    // The old worker cannot copy files that the server no longer holds, and one of version 0.1.1 does not answer at all.
    const old = ours.active!;
    old.answers = false;
    ours.onUpdate = () => workers.install(ours, KEPT);
    assert.equal(await keepCopy({ ...tools, wait: (_milliseconds, signal) => wait(1_000, signal) }), 'kept');
    assert.equal(ours.updates, 1);
    assert.equal(old.asked, 0);
    assert.equal(ours.waiting?.asked, 1);
    assert.deepEqual([...caches.names], ['stillsays-site-new']);
  });

  test('is not said to be kept where another tab removes it before the worker has made it again, and leaves nothing behind', async () => {
    const { tools, workers, caches } = browser();
    const ours = workers.add(ROOT, KEPT);
    caches.names.add('stillsays-site-a1b2c3');
    workers.unchanged = true;
    assert.equal(await removeCopy(tools), true);
    // The other tab removes the copy after this page has registered the worker again. The worker cannot see that, so it makes its copy and answers.
    const worker = ours.active!;
    const post = worker.postMessage.bind(worker);
    worker.postMessage = (data, transfer) => {
      if (data === KEEP_WHOLE) ours.unregistered = true;
      post(data, transfer);
    };
    assert.equal(await keepCopy(tools), 'failed');
    assert.equal(await findCopy(tools), undefined);
    assert.deepEqual([...caches.names], []);
  });

  test('is not said to be kept where the worker cannot make its removed copy again', async () => {
    const { tools, workers, caches } = browser();
    const ours = workers.add(ROOT, KEPT);
    caches.names.add('stillsays-site-a1b2c3');
    ours.active!.refills = false;
    workers.unchanged = true;
    assert.equal(await removeCopy(tools), true);
    assert.equal(await keepCopy(tools), 'failed');
    assert.equal(await findCopy(tools), undefined);
    assert.deepEqual([...caches.names], []);
  });

  test('is removed where its worker does not answer in time, as one of version 0.1.1 never does', async () => {
    const { tools, workers, caches } = browser();
    const ours = workers.add(ROOT, KEPT);
    ours.active!.answers = false;
    workers.unchanged = true;
    caches.names.add('stillsays-models-v1');
    const waited: number[] = [];
    const expired: Wait = async (milliseconds) => {
      waited.push(milliseconds);
    };
    assert.equal(await keepCopy({ ...tools, wait: expired }), 'timed out');
    assert.deepEqual(waited, [KEEP_WHOLE_LIMIT]);
    assert.equal(ours.unregistered, true);
    assert.deepEqual([...caches.names], ['stillsays-models-v1']);
  });

  test('stops the clock once the worker answers, and ignores an answer that comes too late', async () => {
    const { tools, workers } = browser();
    const ours = workers.add(ROOT, KEPT);
    workers.unchanged = true;
    let clock: AbortSignal | undefined;
    const watched: Wait = (_milliseconds, signal) => {
      clock = signal;
      return new Promise(() => undefined);
    };
    assert.equal(await keepCopy({ ...tools, wait: watched }), 'kept');
    assert.equal(clock?.aborted, true);
    // The answer arrives after the time has run out.
    let answer: (() => void) | undefined;
    const late = ours.active!;
    late.postMessage = (_data, transfer = []) => {
      answer = () => (transfer[0] as MessagePort).postMessage(true);
    };
    assert.equal(await keepCopy({ ...tools, wait: async () => undefined }), 'timed out');
    answer?.();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(ours.unregistered, true);
  });

  test('waits for the time given unless the clock is stopped', async () => {
    const started = Date.now();
    await wait(20, new AbortController().signal);
    assert.ok(Date.now() - started >= 15);
    const stopped = new AbortController();
    let ended = false;
    void wait(20, stopped.signal).then(() => {
      ended = true;
    });
    stopped.abort();
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(ended, false);
  });

  test('is not kept where the browser refuses the worker', async () => {
    const { tools } = browser('refused');
    assert.equal(await keepCopy(tools), 'failed');
    assert.equal(await keepCopy({ ...tools, workers: undefined }), 'failed');
  });

  test('is removed with every earlier copy, and the models and other sites are left alone', async () => {
    const { tools, workers, caches } = browser();
    const elsewhere = workers.add('https://example.test/');
    const ours = workers.add(ROOT);
    for (const name of ['stillsays-site-a1b2c3', 'stillsays-site-d4e5f6', 'stillsays-models-v1', 'other-site-v2']) caches.names.add(name);
    assert.equal(await removeCopy(tools), true);
    assert.equal(ours.unregistered, true);
    assert.equal(elsewhere.unregistered, false);
    assert.deepEqual([...caches.names], ['stillsays-models-v1', 'other-site-v2']);
  });

  test('is removed on request also where version 0.1.0 kept it', async () => {
    const { tools, workers, caches } = browser();
    const old = workers.add(ROOT, BARE);
    caches.names.add('stillsays-site-a1b2c3');
    assert.equal(await removeCopy(tools), true);
    assert.equal(old.unregistered, true);
    assert.deepEqual([...caches.names], []);
  });

  test('can be removed where no worker is left, as after a copy that failed', async () => {
    const { tools, caches } = browser();
    caches.names.add('stillsays-site-a1b2c3');
    assert.equal(await removeCopy(tools), true);
    assert.deepEqual([...caches.names], []);
  });
});

describe('a page that finds a copy', () => {
  test('keeps one that the visitor asked for', async () => {
    const { tools, workers, caches } = browser();
    const ours = workers.add(ROOT, KEPT);
    caches.names.add('stillsays-site-a1b2c3');
    assert.equal(await settleCopy(tools), ours);
    assert.equal(ours.unregistered, false);
    assert.deepEqual([...caches.names], ['stillsays-site-a1b2c3']);
  });

  test('removes one that version 0.1.0 kept without asking, and leaves the models and other sites alone', async () => {
    const { tools, workers, caches } = browser();
    const elsewhere = workers.add('https://example.test/', 'https://example.test/sw.js');
    const old = workers.add(ROOT, BARE);
    for (const name of [OLD_CACHE, 'stillsays-models-v1', 'other-site-v2']) caches.names.add(name);
    assert.equal(await settleCopy(tools), undefined);
    assert.equal(old.unregistered, true);
    assert.equal(elsewhere.unregistered, false);
    assert.deepEqual([...caches.names], ['stillsays-models-v1', 'other-site-v2']);
    assert.equal(caches.listed, 0);
  });

  test('judges by the newest worker, which a new visit meets', async () => {
    // The visitor asked for a copy while a page of version 0.1.0 was still open.
    const asked = browser();
    const ours = asked.workers.add(ROOT, BARE, KEPT);
    assert.equal(await settleCopy(asked.tools), ours);
    assert.equal(ours.unregistered, false);
    // A worker that the browser has updated from version 0.1.0 waits to remove the copy, so the page removes it now.
    const updated = browser();
    const old = updated.workers.add(ROOT, BARE, BARE);
    assert.equal(await settleCopy(updated.tools), undefined);
    assert.equal(old.unregistered, true);
  });

  test('finds nothing where the browser cannot keep a copy', async () => {
    const { tools } = browser();
    assert.equal(await settleCopy({ ...tools, workers: undefined }), undefined);
  });

  test('without any copy, deletes the caches of version 0.1.0 by name, and leaves everything else alone', async () => {
    // A worker of version 0.1.0 that serves an open page opens its cache again after another page removed the copy.
    const { tools, workers, caches } = browser();
    workers.add('https://example.test/', 'https://example.test/sw.js');
    for (const name of [...FIRST_VERSION_CACHES, 'stillsays-site-a1b2c3', 'stillsays-models-v1', 'other-site-v2']) caches.names.add(name);
    assert.equal(await settleCopy(tools), undefined);
    assert.deepEqual([...caches.names], ['stillsays-site-a1b2c3', 'stillsays-models-v1', 'other-site-v2']);
    assert.equal(caches.listed, 0);
  });

  test('names the caches of the two builds that version 0.1.0 deployed', () => {
    assert.deepEqual(FIRST_VERSION_CACHES, ['stillsays-site-ef51252b34fe', 'stillsays-site-8b4cfcc00b04']);
  });

  test('leaves alone a copy that a page in another tab is making, before its worker has started', async () => {
    const { tools, workers, caches } = browser();
    const making = new FakeRegistration(ROOT);
    workers.registrations.push(making);
    caches.names.add(OLD_CACHE);
    assert.equal(await settleCopy(tools), undefined);
    assert.equal(making.unregistered, false);
    assert.deepEqual([...caches.names], [OLD_CACHE]);
  });

  test('deletes nothing where the browser gives no answer about its workers', async () => {
    const { tools, caches } = browser();
    caches.names.add(OLD_CACHE);
    const silent = { ...tools, workers: { getRegistration: () => Promise.reject(new DOMException('refused', 'SecurityError')) } as unknown as OfflineTools['workers'] };
    assert.equal(await settleCopy(silent), undefined);
    assert.deepEqual([...caches.names], [OLD_CACHE]);
  });
});

describe('the watch on every page', () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'caches');

  /** Gives the page the browser's workers and caches, which Node does not have. */
  function open(workers: FakeWorkers, caches: FakeCaches): void {
    Object.defineProperty(globalThis.navigator, 'serviceWorker', { configurable: true, value: workers });
    Object.defineProperty(globalThis, 'caches', { configurable: true, value: caches });
  }

  afterEach(() => {
    delete (globalThis.navigator as unknown as Record<string, unknown>)['serviceWorker'];
    if (saved) Object.defineProperty(globalThis, 'caches', saved);
    else delete (globalThis as Record<string, unknown>)['caches'];
  });

  test('watches a copy that the visitor asked for and looks for a new version, without removing it', async () => {
    const { workers, caches } = browser();
    const ours = workers.add(ROOT, KEPT);
    caches.names.add('stillsays-site-a1b2c3');
    open(workers, caches);
    assert.equal(await watchOfflineCopy(ROOT), ours);
    assert.deepEqual(ours.listened, ['updatefound']);
    assert.equal(ours.updates, 1);
    assert.equal(ours.unregistered, false);
    assert.deepEqual([...caches.names], ['stillsays-site-a1b2c3']);
  });

  test('removes a copy that version 0.1.0 kept without asking, and does not watch it', async () => {
    const { workers, caches } = browser();
    const old = workers.add(ROOT, BARE);
    for (const name of [OLD_CACHE, 'stillsays-models-v1']) caches.names.add(name);
    open(workers, caches);
    assert.equal(await watchOfflineCopy(ROOT), undefined);
    assert.deepEqual(old.listened, []);
    assert.equal(old.updates, 0);
    assert.equal(old.unregistered, true);
    assert.deepEqual([...caches.names], ['stillsays-models-v1']);
  });

  test('registers nothing where there is no copy', async () => {
    const { workers, caches } = browser();
    open(workers, caches);
    assert.equal(await watchOfflineCopy(ROOT), undefined);
    assert.deepEqual(workers.scripts, []);
    assert.deepEqual([...caches.names], []);
    assert.equal(caches.listed, 0);
  });
});
