/**
 * Writes models.lock.json from Mozilla's public list of models. Each file is
 * downloaded once, because the list gives a checksum for some of them only.
 *
 *   node scripts/lock-models.ts                 all languages below
 *   node scripts/lock-models.ts es ur           these only, others kept as they are
 *   node scripts/lock-models.ts --keep es,ur    also leave their files in public/models
 */

import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import type { FileRole, LockedModel, ModelFile, ModelLock } from '../src/translate/models.ts';
import { download, languageList, lockFile, megabytes, publicFolder, root, sha256, writeWhole } from './models.ts';

const REGISTRY =
  'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json';

/** Languages often asked for in UK public services that have a released model. */
const LANGUAGES = [
  'ar', 'bg', 'bn', 'cs', 'de', 'el', 'es', 'fa', 'fr', 'gu', 'hi', 'hu', 'it', 'lt',
  'nl', 'pl', 'pt', 'ro', 'ru', 'sq', 'ta', 'tr', 'uk', 'ur', 'vi', 'zh',
];

/**
 * 'base-memory' translates better than 'tiny' and needs less memory than
 * 'base', which matters on the older computers found in offices.
 */
const PREFERENCE = ['base-memory', 'tiny', 'base'];

const ROLES: Record<string, FileRole> = {
  model: 'model',
  lexicalShortlist: 'lex',
  vocab: 'vocab',
  srcVocab: 'srcvocab',
  trgVocab: 'trgvocab',
};

interface RegistryEntry {
  architecture: string;
  releaseStatus: string | null;
  files: Record<string, { path: string; uncompressedHash?: string }>;
}

interface Registry {
  generated: string;
  baseUrl: string;
  models: Record<string, RegistryEntry[]>;
}

function released(registry: Registry, lang: string): RegistryEntry | undefined {
  const entries = (registry.models[`${lang}-en`] ?? []).filter((entry) =>
    entry.releaseStatus?.startsWith('Release'),
  );
  return PREFERENCE.map((wanted) => entries.find((entry) => entry.architecture === wanted)).find(Boolean);
}

async function pin(registry: Registry, lang: string, keep: boolean): Promise<LockedModel | undefined> {
  const entry = released(registry, lang);
  if (!entry) return undefined;
  const files: Partial<Record<FileRole, ModelFile>> = {};
  for (const [kind, { path, uncompressedHash }] of Object.entries(entry.files)) {
    const role = ROLES[kind];
    if (!role) throw new Error(`${lang}: unknown kind of file '${kind}'`);
    const packed = await download(`${registry.baseUrl}/${path}`);
    const raw = gunzipSync(packed);
    const rawSha256 = sha256(raw);
    if (uncompressedHash && uncompressedHash !== rawSha256) {
      throw new Error(`${lang}: ${path} does not match the checksum in the list`);
    }
    const name = path.slice(path.lastIndexOf('/') + 1);
    files[role] = { path, name, bytes: packed.length, sha256: sha256(packed), rawBytes: raw.length, rawSha256 };
    if (keep) await writeWhole(resolve(publicFolder, 'models', lang, name), packed);
  }
  return { architecture: entry.architecture, files };
}

async function pinEngine(): Promise<ModelLock['engine']> {
  const name = 'bergamot-translator.wasm';
  const bytes = await readFile(resolve(root, 'vendor/bergamot', name));
  return { version: 'v0.6.0', name, bytes: bytes.length, sha256: sha256(bytes) };
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { keep: { type: 'string', multiple: true, default: [] } },
});
const only = languageList(positionals);
const keep = new Set(languageList(values.keep));

const registry = JSON.parse(new TextDecoder().decode(await download(REGISTRY))) as Registry;
const previous: ModelLock['models'] = only.length
  ? (JSON.parse(await readFile(lockFile, 'utf8')) as ModelLock).models
  : {};

const models = { ...previous };
for (const lang of only.length ? only : LANGUAGES) {
  const model = await pin(registry, lang, keep.has(lang));
  if (!model) {
    console.log(`${lang}: no released model into English`);
    continue;
  }
  models[lang] = model;
  const size = Object.values(model.files).reduce((sum, file) => sum + file.bytes, 0);
  console.log(`${lang}: ${model.architecture}, ${megabytes(size)}`);
}

const lock: ModelLock = {
  source: registry.baseUrl,
  registry: REGISTRY,
  registryGenerated: registry.generated,
  licence: 'MPL-2.0',
  engine: await pinEngine(),
  models: Object.fromEntries(Object.entries(models).sort(([a], [b]) => (a < b ? -1 : 1))),
};
await writeFile(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
