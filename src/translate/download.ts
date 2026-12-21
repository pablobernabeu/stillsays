/** Fetches pinned files from the site itself, checks them and keeps them. */

import { TranslateError } from './errors.ts';

/**
 * The number changes only if the way of storing changes. A new model gets a
 * new address, because its checksum is part of it, so it needs no new number.
 */
export const MODEL_CACHE_PREFIX = 'stillsays-models-';
export const MODEL_CACHE = `${MODEL_CACHE_PREFIX}v1`;

export interface Pinned {
  url: string;
  /** Size as downloaded, for the progress report. */
  bytes: number;
  /** Size and checksum of the content, unpacked where it is compressed. */
  rawBytes: number;
  rawSha256: string;
}

export interface DownloadTools {
  fetch: typeof globalThis.fetch;
  /** Absent where the browser offers no storage, as in some private windows. */
  caches?: CacheStorage | undefined;
}

export interface DownloadReport {
  /** Bytes received since the last call. Negative when a download restarts. */
  received(bytes: number, fromCache: boolean): void;
}

export async function getPinned(
  file: Pinned,
  tools: DownloadTools,
  report: DownloadReport,
  signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  const cache = await openCache(tools);
  const kept = await cache?.match(file.url).catch(() => undefined);
  if (kept) {
    const packed = new Uint8Array(await kept.arrayBuffer());
    const content = await checkedContent(packed, file);
    stopIfCancelled(signal);
    if (content) {
      report.received(file.bytes, true);
      return content;
    }
    await cache?.delete(file.url);
  }

  // A wrong file can come from a cache on the way, so it gets a second try.
  for (const mode of ['default', 'reload'] as const) {
    const packed = await download(file, tools, report, signal, mode);
    const content = await checkedContent(packed, file);
    stopIfCancelled(signal);
    if (content) {
      // The store is opened again here, because a page opened in another tab during the first download finds it empty and removes it.
      // A full disk must not stop the translation that is about to start.
      await (await openCache(tools))?.put(file.url, new Response(packed)).catch(() => undefined);
      return content;
    }
    report.received(-packed.length, false);
  }
  throw new TranslateError('checksum', file.url);
}

/** Removes files that no current address refers to, such as older models. */
export async function dropOldDownloads(tools: DownloadTools, current: ReadonlySet<string>): Promise<void> {
  try {
    for (const name of (await tools.caches?.keys()) ?? []) {
      if (name.startsWith(MODEL_CACHE_PREFIX) && name !== MODEL_CACHE) await tools.caches?.delete(name);
    }
    const cache = await tools.caches?.open(MODEL_CACHE);
    for (const request of (await cache?.keys()) ?? []) {
      if (!current.has(request.url)) await cache?.delete(request);
    }
  } catch {
    // Tidying up is worth no error message.
  }
}

/**
 * Deletes the store for models if it holds no file. Version 0.1.0 made an
 * empty store whenever the page offered a translation, before anybody had
 * asked for one. The storage is read here, because some browsers throw an
 * error when a page reads it where storage is refused.
 */
export async function dropEmptyStore(storage: () => CacheStorage | undefined): Promise<void> {
  try {
    const caches = storage();
    if (!caches || !(await caches.has(MODEL_CACHE))) return;
    const files = await (await caches.open(MODEL_CACHE)).keys();
    if (files.length === 0) await caches.delete(MODEL_CACHE);
  } catch {
    // Where storage is refused, nothing was stored either.
  }
}

export async function openCache(tools: DownloadTools): Promise<Cache | undefined> {
  try {
    return await tools.caches?.open(MODEL_CACHE);
  } catch {
    return undefined;
  }
}

async function download(
  file: Pinned,
  tools: DownloadTools,
  report: DownloadReport,
  signal: AbortSignal,
  cache: RequestCache,
): Promise<Uint8Array<ArrayBuffer>> {
  try {
    // A redirect could lead to another site, so it counts as a failure.
    const response = await tools.fetch(file.url, { signal, cache, redirect: 'error' });
    if (!response.ok) throw new TranslateError('unavailable', `${file.url} answered ${response.status}`);
    return await readAll(response, (bytes) => report.received(bytes, false));
  } catch (error) {
    stopIfCancelled(signal);
    if (error instanceof TranslateError) throw error;
    if (error instanceof RangeError) throw new TranslateError('no-memory', String(error));
    throw new TranslateError('offline', `${file.url}: ${String(error)}`);
  }
}

async function readAll(response: Response, received: (bytes: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const reader = response.body.getReader();
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    chunks.push(chunk.value);
    received(chunk.value.length);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/**
 * The checksum covers the unpacked content, because some servers unpack
 * '.gz' files on the way and the browser then never sees the original bytes.
 */
async function checkedContent(
  packed: Uint8Array<ArrayBuffer>,
  file: Pinned,
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const isPacked = packed[0] === 0x1f && packed[1] === 0x8b;
  const content = isPacked ? await unpack(packed, file.rawBytes) : packed;
  if (content?.length !== file.rawBytes) return undefined;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', content));
  const sum = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return sum === file.rawSha256 ? content : undefined;
}

async function unpack(packed: Uint8Array<ArrayBuffer>, size: number): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const content = new Uint8Array(size);
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  let at = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      if (at + chunk.value.length > size) {
        await reader.cancel();
        return undefined;
      }
      content.set(chunk.value, at);
      at += chunk.value.length;
    }
  } catch {
    return undefined;
  }
  return at === size ? content : undefined;
}

function stopIfCancelled(signal: AbortSignal): void {
  if (signal.aborted) throw new TranslateError('cancelled');
}
