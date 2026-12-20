/** Helpers shared by the scripts that fetch, check or pin model files. */

import { createHash } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ModelLock } from '../src/translate/models.ts';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const publicFolder = resolve(root, 'public');
export const lockFile = resolve(root, 'models.lock.json');

const ATTEMPTS = 3;

export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function megabytes(bytes: number): string {
  return `${(bytes / 1e6).toFixed(1)} MB`;
}

export function sourceAddress(lock: ModelLock, file: { path: string }): string {
  return `${lock.source}/${file.path}`;
}

/** Fetches a whole file, trying again when the connection drops. */
export async function download(address: string, headers: Record<string, string> = {}): Promise<Uint8Array> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(address, { headers });
      if (!response.ok) throw new Error(`the server answered ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (attempt === ATTEMPTS) {
        throw new Error(`Could not download ${address}: ${reasonOf(error)}`);
      }
      await new Promise((done) => setTimeout(done, attempt * 2000));
    }
  }
}

/** Writes beside the target first, so an interrupted run leaves no half file. */
export async function writeWhole(path: string, bytes: Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const partial = `${path}.part`;
  try {
    await writeFile(partial, bytes);
    await rename(partial, path);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
}

/** Splits 'es,pl ar' or several arguments into language codes. */
export function languageList(values: string[]): string[] {
  return values.flatMap((value) => value.split(/[\s,]+/)).filter(Boolean);
}

export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
