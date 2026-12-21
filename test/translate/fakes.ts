/** Stand-ins for the server, the browser's storage and the worker. */

import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import type { WorkerLike } from '../../src/translate/client.ts';
import type { ModelFile, ModelLock } from '../../src/translate/models.ts';
import type { Reply, Request } from '../../src/translate/protocol.ts';

export const BASE = 'https://stillsays.test/app/';

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const CONTENT = {
  model: Buffer.from('weights '.repeat(5000)),
  lex: Buffer.from('shortlist '.repeat(500)),
  vocab: Buffer.from('vocabulary '.repeat(500)),
};
const WASM = Buffer.from('engine '.repeat(1000));

function pinned(name: string, raw: Uint8Array): ModelFile {
  const packed = gzipSync(raw);
  return {
    name,
    path: `models/${name}`,
    bytes: packed.length,
    sha256: sha256(packed),
    rawBytes: raw.length,
    rawSha256: sha256(raw),
  };
}

function model(lang: string) {
  return {
    architecture: 'tiny',
    files: {
      model: pinned(`model.${lang}en.bin.gz`, CONTENT.model),
      lex: pinned(`lex.${lang}en.bin.gz`, CONTENT.lex),
      vocab: pinned(`vocab.${lang}en.spm.gz`, CONTENT.vocab),
    },
  };
}

export const LOCK: ModelLock = {
  source: 'https://models.test',
  registry: 'https://models.test/list.json',
  registryGenerated: '2026-01-01T00:00:00Z',
  licence: 'MPL-2.0',
  engine: { version: 'test', name: 'engine.wasm', bytes: WASM.length, sha256: sha256(WASM) },
  models: { es: model('es'), ur: model('ur') },
};

export const DOWNLOAD_BYTES = Object.values(LOCK.models['es']?.files ?? {}).reduce((sum, file) => sum + file.bytes, WASM.length);

type Answer = (url: URL, options: RequestInit) => Response | Promise<Response>;

/** Serves the right files, and counts what was asked for. */
export class FakeSite {
  readonly requests: string[] = [];
  readonly options: RequestInit[] = [];
  /** Replaces the normal answer. */
  answer: Answer | undefined;

  readonly fetch = (async (input: string, options: RequestInit = {}) => {
    const url = new URL(input);
    this.requests.push(url.href);
    this.options.push(options);
    options.signal?.throwIfAborted();
    return (this.answer ?? FakeSite.normal)(url, options);
  }) as typeof globalThis.fetch;

  static normal(this: void, url: URL): Response {
    const name = url.pathname.split('/').at(-1) ?? '';
    if (name === 'engine.wasm') return new Response(new Uint8Array(WASM));
    const role = name.split('.')[0] as keyof typeof CONTENT;
    return new Response(new Uint8Array(gzipSync(CONTENT[role])));
  }

  /** As from a server that unpacks '.gz' files on the way. */
  static unpacked(this: void, url: URL): Response {
    const role = (url.pathname.split('/').at(-1) ?? '').split('.')[0] as keyof typeof CONTENT;
    return CONTENT[role] ? new Response(new Uint8Array(CONTENT[role])) : FakeSite.normal(url);
  }
}

/** The part of the Cache API that the client uses. */
export class FakeCaches {
  readonly stores = new Map<string, Map<string, Uint8Array>>();
  /** Makes every write fail, as on a full disk. */
  full = false;

  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }

  async has(name: string): Promise<boolean> {
    return this.stores.has(name);
  }

  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }

  async open(name: string): Promise<Cache> {
    const store = this.stores.get(name) ?? new Map<string, Uint8Array>();
    this.stores.set(name, store);
    const cache = {
      keys: async () => [...store.keys()].map((url) => ({ url })),
      match: async (url: string) => {
        const bytes = store.get(url);
        return bytes && new Response(new Uint8Array(bytes));
      },
      put: async (url: string, response: Response) => {
        if (this.full) throw new DOMException('full', 'QuotaExceededError');
        store.set(url, new Uint8Array(await response.arrayBuffer()));
      },
      delete: async (request: string | { url: string }) =>
        store.delete(typeof request === 'string' ? request : request.url),
    };
    return cache as unknown as Cache;
  }

  asStorage(): CacheStorage {
    return this as unknown as CacheStorage;
  }
}

/** Answers like the real worker, in capital letters in place of English. */
export class FakeWorker implements WorkerLike {
  static readonly all: FakeWorker[] = [];
  readonly url: string;
  readonly received: Request[] = [];
  terminated = false;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  /** Replaces the normal reply. No reply is sent for undefined. */
  reply: (request: Request) => Reply | undefined = (request) => ({
    id: request.id,
    ok: true,
    text: request.type === 'translate' ? request.text.toUpperCase() : '',
    memoryBytes: 1,
  });

  constructor(url: string) {
    this.url = url;
    FakeWorker.all.push(this);
  }

  postMessage(message: unknown): void {
    const request = message as Request;
    this.received.push(request);
    setImmediate(() => {
      const data = this.terminated ? undefined : this.reply(request);
      if (data) this.onmessage?.({ data } as MessageEvent);
    });
  }

  terminate(): void {
    this.terminated = true;
  }

  get sentences(): string[] {
    return this.received.flatMap((request) => (request.type === 'translate' ? [request.text] : []));
  }
}
