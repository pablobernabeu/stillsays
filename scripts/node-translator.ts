/**
 * The translation engine in Node, for the benchmark and the tests. It reads
 * the vendored engine and the models in public/models, and runs the same code
 * as the page without a browser or a network.
 */

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { runInThisContext } from 'node:vm';
import { gunzipSync } from 'node:zlib';
import { startEngine, type Engine, type LoadBergamot, type ModelBytes } from '../src/translate/engine.ts';
import { modelFilePath, modelFiles, modelFor, modelLock } from '../src/translate/models.ts';
import { publicFolder, root, sha256 } from './models.ts';

const vendorFolder = resolve(root, 'vendor/bergamot');

export function hasModel(lang: string): boolean {
  const model = modelFor(lang);
  return (
    model !== undefined &&
    modelFiles(model).every(([, file]) => existsSync(resolve(publicFolder, modelFilePath(lang, file))))
  );
}

/** Each call starts an engine of its own, which takes about 250 MB. */
export async function openEngine(lang: string, mostMemory?: number): Promise<Engine> {
  const model = modelFor(lang);
  if (!model) throw new Error(`there is no model for '${lang}'`);
  const files: ModelBytes = {};
  for (const [role, file] of modelFiles(model)) {
    const raw = gunzipSync(await readFile(resolve(publicFolder, modelFilePath(lang, file))));
    if (sha256(raw) !== file.rawSha256) throw new Error(`${lang}: ${file.name} does not match the lock file`);
    files[role] = raw;
  }
  const script = await readFile(resolve(vendorFolder, 'bergamot-translator.js'), 'utf8');
  const wasm = await readFile(resolve(vendorFolder, modelLock.engine.name));
  const loadBergamot = runInThisContext(`${script}\nloadBergamot`) as LoadBergamot;
  return startEngine(loadBergamot, new Uint8Array(wasm).buffer, files, lang, mostMemory);
}
