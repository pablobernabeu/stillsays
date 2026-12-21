/**
 * Translates sentences into English on the device. The page downloads the
 * engine and one model from its own site, checks them, and hands them to a
 * worker. Nothing that the user typed leaves the page.
 */

import type { LangCode } from '../engine/types.ts';
import { dropOldDownloads, getPinned, MODEL_CACHE, openCache, type DownloadTools, type Pinned } from './download.ts';
import type { ModelBytes } from './engine.ts';
import { engineError, TranslateError } from './errors.ts';
import {
  ENGINE_FOLDER,
  modelFilePath,
  modelFiles,
  modelFor,
  modelLanguages,
  modelLock,
  type FileRole,
  type ModelLock,
} from './models.ts';
import type { Reply, Request } from './protocol.ts';
import { cleanSentence, hasWords, splitLong } from './sentences.ts';

export { MODEL_CACHE_PREFIX } from './download.ts';
export { TranslateError, type TranslateErrorCode } from './errors.ts';
export { modelBytes, modelLanguages } from './models.ts';

/** Served at the root of the site by the build. */
export const WORKER_FILE = 'translate-worker.js';
const ENGINE_SCRIPT = 'bergamot-translator.js';

/** Enough for a long report, so that a second comparison is instant. */
const REMEMBERED_SENTENCES = 20_000;

export interface LoadProgress {
  /** 'start' follows when all bytes are there and takes about a second. */
  phase: 'download' | 'start';
  loadedBytes: number;
  totalBytes: number;
  /** True while everything so far came from an earlier download. */
  fromCache: boolean;
}

export interface Translator {
  /** The language that is ready, if any. */
  readonly lang: LangCode | undefined;
  /** Memory that the engine takes, for measurements. 0 when none is loaded. */
  readonly memoryBytes: number;
  /** Loads one model and lets go of the one before. */
  load(lang: LangCode, onProgress?: (progress: LoadProgress) => void, signal?: AbortSignal): Promise<void>;
  /** One English sentence for each sentence, in order. */
  translate(
    sentences: readonly string[],
    onProgress?: (done: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<string[]>;
  /** True when a model can be loaded without a download. */
  isDownloaded(lang: LangCode): Promise<boolean>;
  /** Deletes all downloaded models from the device. */
  removeDownloads(): Promise<void>;
  /** Stops all work and frees the memory. `load` starts afresh. */
  dispose(): void;
}

/** What the translator needs from a worker, so that tests can stand in. */
export interface WorkerLike {
  postMessage(message: unknown, transfer: Transferable[]): void;
  terminate(): void;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

export interface TranslatorOptions {
  /** Address of the root of the site. It has to be on the site itself. */
  baseUrl: string | URL;
  /** Stand-ins for tests. */
  lock?: ModelLock;
  tools?: DownloadTools;
  startWorker?: (url: string) => WorkerLike;
}

export function createTranslator(options: TranslatorOptions): Translator {
  return new BrowserTranslator(options);
}

/** The shortest WebAssembly module that uses the 128-bit instructions. */
const SIMD_PROBE = Uint8Array.of(
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
);

/** False where the engine cannot run, so that the page need not offer it. */
export function canTranslate(): boolean {
  return (
    typeof Worker === 'function' &&
    typeof DecompressionStream === 'function' &&
    typeof Intl.Segmenter === 'function' &&
    // Missing on pages served without HTTPS.
    typeof globalThis.crypto?.subtle === 'object' &&
    typeof WebAssembly === 'object' &&
    WebAssembly.validate(SIMD_PROBE)
  );
}

class BrowserTranslator implements Translator {
  readonly #base: string;
  readonly #lock: ModelLock;
  readonly #tools: DownloadTools;
  readonly #startWorker: (url: string) => WorkerLike;
  readonly #injected: boolean;
  #running: RunningModel | undefined;
  #loading: AbortController | undefined;
  #remembered = new Map<string, string>();

  constructor({ baseUrl, lock = modelLock, tools, startWorker }: TranslatorOptions) {
    const page = globalThis.location?.href;
    const base = new URL('./', new URL(baseUrl, page));
    if (page && base.origin !== new URL(page).origin) {
      throw new TypeError('the translator may only use files from its own site');
    }
    this.#base = base.href;
    this.#lock = lock;
    this.#tools = tools ?? { fetch: (...request) => fetch(...request), caches: globalThis.caches };
    this.#startWorker = startWorker ?? workerUnderPagePolicy;
    this.#injected = startWorker !== undefined;
  }

  get lang(): LangCode | undefined {
    return this.#running?.lang;
  }

  get memoryBytes(): number {
    return this.#running?.memoryBytes ?? 0;
  }

  async load(lang: LangCode, onProgress?: (progress: LoadProgress) => void, signal?: AbortSignal): Promise<void> {
    if (this.#running?.lang === lang) return;
    if (!modelFor(lang, this.#lock)) throw new TranslateError('unsupported', `no model for '${lang}'`);
    if (!this.#injected && !canTranslate()) throw new TranslateError('unsupported', 'this browser');
    // Two models at once would need twice the memory.
    this.dispose();
    const loading = new AbortController();
    this.#loading = loading;
    const unlink = link(signal, loading);
    try {
      const { wasm, files } = await this.#download(lang, loading.signal, onProgress);
      const running = new RunningModel(lang, this.#startWorker(this.#url(WORKER_FILE)));
      try {
        await running.start(this.#url(`${ENGINE_FOLDER}/${ENGINE_SCRIPT}`), wasm, files, loading.signal);
        if (loading.signal.aborted) throw new TranslateError('cancelled');
      } catch (error) {
        running.close();
        throw error;
      }
      this.#running = running;
    } catch (error) {
      throw engineError(error);
    } finally {
      unlink();
      if (this.#loading === loading) this.#loading = undefined;
    }
    await dropOldDownloads(this.#tools, this.#currentUrls());
  }

  async translate(
    sentences: readonly string[],
    onProgress?: (done: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<string[]> {
    const running = this.#running;
    if (!running) throw new TranslateError('engine', 'no model is loaded');
    const translations: string[] = [];
    for (const sentence of sentences) {
      if (signal?.aborted) throw new TranslateError('cancelled');
      translations.push(await this.#translateOne(running, sentence, signal));
      onProgress?.(translations.length, sentences.length);
    }
    return translations;
  }

  /**
   * One sentence at a time. Groups are not faster, they change some of the
   * translations, and they would delay the moment at which the user can stop.
   */
  async #translateOne(running: RunningModel, sentence: string, signal?: AbortSignal): Promise<string> {
    const text = cleanSentence(sentence);
    if (!hasWords(text)) return text;
    const known = this.#remembered.get(text);
    if (known !== undefined) return known;
    const pieces: string[] = [];
    try {
      for (const piece of splitLong(text)) pieces.push(await running.translate(piece, signal));
    } catch (error) {
      const typed = engineError(error);
      // The engine cannot go on after an error of its own.
      if (typed.code !== 'cancelled' && this.#running === running) this.dispose();
      throw typed;
    }
    const translation = cleanSentence(pieces.join(' '));
    if (this.#remembered.size < REMEMBERED_SENTENCES && this.#running === running) {
      this.#remembered.set(text, translation);
    }
    return translation;
  }

  async isDownloaded(lang: LangCode): Promise<boolean> {
    const model = this.#pinnedFiles(lang).map(([, file]) => file);
    // Opening the cache would make an empty one, and nothing is stored before somebody asks for a translation.
    if (model.length === 0 || !(await this.#tools.caches?.has(MODEL_CACHE).catch(() => false))) return false;
    const cache = await openCache(this.#tools);
    if (!cache) return false;
    const needed = [this.#pinnedEngine(), ...model];
    const found = await Promise.all(needed.map((file) => cache.match(file.url).catch(() => undefined)));
    return found.every(Boolean);
  }

  async removeDownloads(): Promise<void> {
    await dropOldDownloads(this.#tools, new Set());
  }

  dispose(): void {
    this.#loading?.abort();
    this.#loading = undefined;
    this.#running?.close();
    this.#running = undefined;
    this.#remembered.clear();
  }

  async #download(
    lang: LangCode,
    signal: AbortSignal,
    onProgress?: (progress: LoadProgress) => void,
  ): Promise<{ wasm: ArrayBuffer; files: ModelBytes }> {
    const engine = this.#pinnedEngine();
    const model = this.#pinnedFiles(lang);
    const totalBytes = model.reduce((sum, [, file]) => sum + file.bytes, engine.bytes);
    let loadedBytes = 0;
    let fromCache = true;
    const tell = (phase: LoadProgress['phase']): void => {
      onProgress?.({ phase, loadedBytes: Math.min(loadedBytes, totalBytes), totalBytes, fromCache });
    };
    const report = {
      received(bytes: number, cached: boolean): void {
        loadedBytes += bytes;
        fromCache &&= cached;
        tell('download');
      },
    };

    tell('download');
    const files: ModelBytes = {};
    for (const [role, file] of model) files[role] = await getPinned(file, this.#tools, report, signal);
    const wasm = await getPinned(engine, this.#tools, report, signal);
    loadedBytes = totalBytes;
    tell('start');
    return { wasm: wasm.buffer, files };
  }

  #url(path: string): string {
    return new URL(path, this.#base).href;
  }

  /** The checksum in the address makes a new model a new file for every cache. */
  #versioned(path: string, sha256: string): string {
    return `${this.#url(path)}?v=${sha256.slice(0, 12)}`;
  }

  #pinnedEngine(): Pinned {
    const { name, bytes, sha256 } = this.#lock.engine;
    return {
      url: this.#versioned(`${ENGINE_FOLDER}/${name}`, sha256),
      bytes,
      rawBytes: bytes,
      rawSha256: sha256,
    };
  }

  #pinnedFiles(lang: LangCode): [FileRole, Pinned][] {
    const model = modelFor(lang, this.#lock);
    if (!model) return [];
    return modelFiles(model).map(([role, file]) => [
      role,
      { ...file, url: this.#versioned(modelFilePath(lang, file), file.rawSha256) },
    ]);
  }

  #currentUrls(): Set<string> {
    const models = modelLanguages(this.#lock).flatMap((lang) => this.#pinnedFiles(lang));
    return new Set([this.#pinnedEngine().url, ...models.map(([, file]) => file.url)]);
  }
}

/** One running worker with one model. */
class RunningModel {
  readonly lang: LangCode;
  readonly #worker: WorkerLike;
  readonly #waiting = new Map<number, { resolve(text: string): void; reject(error: TranslateError): void }>();
  #lastId = 0;
  memoryBytes = 0;

  constructor(lang: LangCode, worker: WorkerLike) {
    this.lang = lang;
    this.#worker = worker;
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const waiting = this.#waiting.get(data.id);
      this.#waiting.delete(data.id);
      if (data.ok) {
        this.memoryBytes = data.memoryBytes;
        waiting?.resolve(data.text);
      } else waiting?.reject(new TranslateError(data.code, data.detail));
    };
    worker.onerror = (event) => {
      this.#rejectAll(engineError(event.message || 'the worker did not start'));
    };
  }

  async start(script: string, wasm: ArrayBuffer, files: ModelBytes, signal: AbortSignal): Promise<void> {
    const buffers = Object.values(files).map((file) => file.buffer as ArrayBuffer);
    const request = { type: 'start', lang: this.lang, script, wasm, files } as const;
    await this.#ask((id) => ({ ...request, id }), [wasm, ...buffers], signal);
  }

  translate(text: string, signal?: AbortSignal): Promise<string> {
    return this.#ask((id) => ({ type: 'translate', id, text }), [], signal);
  }

  close(): void {
    this.#worker.terminate();
    this.#rejectAll(new TranslateError('cancelled', 'the translator was disposed of'));
  }

  /**
   * A cancelled request is given up at once. The worker finishes the sentence
   * it is working on, and its late reply finds nobody waiting.
   */
  #ask(request: (id: number) => Request, transfer: Transferable[], signal?: AbortSignal): Promise<string> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new TranslateError('cancelled'));
      const id = ++this.#lastId;
      const cancel = (): void => {
        this.#waiting.delete(id);
        reject(new TranslateError('cancelled'));
      };
      const settled = (): void => signal?.removeEventListener('abort', cancel);
      signal?.addEventListener('abort', cancel, { once: true });
      this.#waiting.set(id, {
        resolve: (text) => (settled(), resolve(text)),
        reject: (error) => (settled(), reject(error)),
      });
      this.#worker.postMessage(request(id), transfer);
    });
  }

  #rejectAll(error: TranslateError): void {
    for (const { reject } of this.#waiting.values()) reject(error);
    this.#waiting.clear();
  }
}

/**
 * A worker loaded from an address obeys the security policy sent with its own
 * file, and a static host sends none. One that starts from a blob inherits
 * the policy of the page, so the rule 'no connections to other sites' holds
 * for the worker as well.
 */
function workerUnderPagePolicy(url: string): WorkerLike {
  const start = new Blob([`importScripts(${JSON.stringify(url)});`], { type: 'text/javascript' });
  const address = URL.createObjectURL(start);
  const worker = new Worker(address);
  const release = (): void => URL.revokeObjectURL(address);
  worker.addEventListener('message', release, { once: true });
  worker.addEventListener('error', release, { once: true });
  return worker;
}

/** Passes the caller's signal on, and returns a function that undoes the link. */
function link(signal: AbortSignal | undefined, to: AbortController): () => void {
  if (!signal) return () => undefined;
  const abort = (): void => to.abort();
  if (signal.aborted) abort();
  signal.addEventListener('abort', abort, { once: true });
  return () => signal.removeEventListener('abort', abort);
}
