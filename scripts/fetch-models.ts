/**
 * Downloads the models named in models.lock.json from Mozilla's public store
 * to public/models, and checks each file. Files that are present and right
 * are kept, so the script can be run again after an interruption.
 *
 *   node scripts/fetch-models.ts              all languages
 *   node scripts/fetch-models.ts es ur        these only
 *   node scripts/fetch-models.ts --check      check what is there, download nothing
 *   node scripts/fetch-models.ts --list       show languages and sizes
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  modelBytes,
  modelFilePath,
  modelFiles,
  modelFor,
  modelLanguages,
  modelLock,
  type ModelFile,
} from '../src/translate/models.ts';
import { download, languageList, megabytes, publicFolder, reasonOf, sha256, sourceAddress, writeWhole } from './models.ts';

type State = 'present' | 'missing' | 'wrong';

async function stateOf(path: string, file: ModelFile): Promise<State> {
  try {
    return sha256(await readFile(path)) === file.sha256 ? 'present' : 'wrong';
  } catch {
    return 'missing';
  }
}

async function fetchFile(path: string, file: ModelFile): Promise<void> {
  const bytes = await download(sourceAddress(modelLock, file));
  if (sha256(bytes) !== file.sha256) throw new Error(`${file.name} does not match its checksum`);
  await writeWhole(path, bytes);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { check: { type: 'boolean', default: false }, list: { type: 'boolean', default: false } },
});

const asked = languageList(positionals);
const unknown = asked.filter((lang) => !modelFor(lang));
if (unknown.length > 0) {
  console.error(`No model in models.lock.json for: ${unknown.join(', ')}`);
  process.exit(1);
}
const languages = asked.length > 0 ? asked : modelLanguages();

let failures = 0;
for (const lang of languages) {
  const size = megabytes(modelBytes(lang) ?? 0);
  if (values.list) {
    console.log(`${lang}  ${size}  ${modelFor(lang)?.architecture}`);
    continue;
  }
  const outcomes: string[] = [];
  for (const [, file] of modelFiles(modelFor(lang) ?? { architecture: '', files: {} })) {
    const path = resolve(publicFolder, modelFilePath(lang, file));
    const state = await stateOf(path, file);
    if (state === 'present') continue;
    if (values.check) {
      failures++;
      outcomes.push(`${file.name} is ${state}`);
      continue;
    }
    try {
      await fetchFile(path, file);
      outcomes.push(`fetched ${file.name}`);
    } catch (error) {
      failures++;
      outcomes.push(reasonOf(error));
    }
  }
  console.log(`${lang}  ${size}  ${outcomes.join(', ') || 'present'}`);
}
if (failures > 0) {
  console.error(`${failures} ${failures === 1 ? 'file is' : 'files are'} not in place.`);
  process.exit(1);
}
