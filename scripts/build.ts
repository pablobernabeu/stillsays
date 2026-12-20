/**
 * Builds the site into dist: bundles the page and the translation worker, and
 * copies public/ and the translation engine.
 *
 *   node scripts/build.ts                  all models in public/models
 *   node scripts/build.ts --models es,ur   only these
 *   node scripts/build.ts --models none
 *
 * Any script, page or manifest may contain the word __BUILD_VERSION__. It is
 * replaced by a short code that changes whenever the content of the site
 * does, so a service worker can name its cache after it. The code and the
 * list of files to keep offline are also in build.json.
 */

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { build, type BuildFailure, type BuildOptions } from 'esbuild';
import { WORKER_FILE } from '../src/translate/client.ts';
import { ENGINE_FOLDER, modelFilePath, modelFiles, modelLanguages, modelLock } from '../src/translate/models.ts';
import { languageList, megabytes, publicFolder, root, sha256 } from './models.ts';

const VERSION_MARK = '__BUILD_VERSION__';
const MARKED_TYPES = new Set(['.html', '.js', '.json', '.webmanifest']);
const ENGINE_TEXTS = ['LICENSE', 'NOTICE', 'THIRD-PARTY-LICENSES.txt'];
const ENGINE_FILES = ['bergamot-translator.js', modelLock.engine.name, ...ENGINE_TEXTS];

/** Browsers that run the engine: 128-bit WebAssembly, `deflate-raw`, `Intl.Segmenter`. */
const BROWSERS = ['chrome109', 'edge109', 'firefox125', 'safari16.4'];

const dist = resolve(root, 'dist');
const vendor = resolve(root, 'vendor/bergamot');

interface EntryPoint {
  source: string;
  output: string;
  format: 'esm' | 'iife';
  /** Puts what is imported later into files of its own. */
  splitting?: boolean;
}

const ENTRIES: EntryPoint[] = [
  // The translator is fetched when somebody has results to translate.
  { source: 'src/app/main.ts', output: 'main.js', format: 'esm', splitting: true },
  { source: 'src/app/background.ts', output: 'background.js', format: 'esm' },
  { source: 'src/app/service-worker.ts', output: 'service-worker.js', format: 'iife' },
  // A classic script, because the engine's own script cannot be imported.
  { source: 'src/translate/worker.ts', output: WORKER_FILE, format: 'iife' },
];

function stop(message: string): never {
  console.error(`The build stopped: ${message}`);
  process.exit(1);
}

function checkSources(): void {
  const needed = [
    ...ENTRIES.map((entry) => entry.source),
    'public/index.html',
    ...ENGINE_FILES.map((name) => `vendor/bergamot/${name}`),
  ];
  const missing = needed.filter((path) => !existsSync(resolve(root, path)));
  if (missing.length > 0) stop(`missing ${missing.join(', ')}`);
}

async function bundle(entry: EntryPoint, models: string[]): Promise<void> {
  const place: BuildOptions = entry.splitting
    ? { outdir: dist, entryNames: entry.output.replace(/\.js$/, ''), chunkNames: 'parts/[name]-[hash]', splitting: true }
    : { outfile: join(dist, entry.output) };
  try {
    await build({
      ...place,
      absWorkingDir: root,
      entryPoints: [entry.source],
      // Read by src/app/languages.ts, so that the page offers only what this build holds.
      define: { SITE_MODELS: JSON.stringify(models.join(' ')) },
      bundle: true,
      minify: true,
      sourcemap: 'linked',
      format: entry.format,
      target: BROWSERS,
      legalComments: 'linked',
      logLevel: 'warning',
    });
  } catch (error) {
    stop(`${entry.source} has ${(error as BuildFailure).errors?.length ?? 'some'} errors`);
  }
}

async function copyPublic(): Promise<void> {
  const models = resolve(publicFolder, 'models');
  await cp(publicFolder, dist, { recursive: true, filter: (path) => path !== models && !path.startsWith(models + sep) });
}

async function copyEngine(): Promise<void> {
  const wasm = await readFile(resolve(vendor, modelLock.engine.name));
  if (sha256(wasm) !== modelLock.engine.sha256) stop(`${modelLock.engine.name} does not match models.lock.json`);
  await mkdir(join(dist, ENGINE_FOLDER), { recursive: true });
  for (const name of ENGINE_FILES) await cp(resolve(vendor, name), join(dist, ENGINE_FOLDER, name));
}

/**
 * Copies the models that are wanted and returns their languages. A model in
 * part, or one that the lock file does not know, would fail in the browser.
 */
async function copyModels(wanted: string[] | undefined): Promise<string[]> {
  const copied: string[] = [];
  for (const lang of wanted ?? modelLanguages()) {
    const model = modelLock.models[lang];
    if (!model) stop(`no model in models.lock.json for '${lang}'`);
    const files = modelFiles(model).map(([, file]) => ({ file, path: resolve(publicFolder, modelFilePath(lang, file)) }));
    const present = files.filter(({ path }) => existsSync(path));
    if (present.length < files.length) {
      if (wanted || present.length > 0) stop(`the model for '${lang}' is incomplete, so run 'npm run models -- ${lang}'`);
      continue;
    }
    for (const { file, path } of files) {
      if (sha256(await readFile(path)) !== file.sha256) stop(`${file.name} does not match models.lock.json`);
      await cp(path, join(dist, modelFilePath(lang, file)));
    }
    copied.push(lang);
  }
  return copied;
}

const isModel = (file: string): boolean => file.startsWith('models/');

async function listFiles(): Promise<string[]> {
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dist, join(entry.parentPath, entry.name)).replaceAll(sep, '/'))
    .sort();
}

/** The same content always gives the same version, on any computer. */
async function stampVersion(files: string[], models: string[]): Promise<string> {
  const hash = createHash('sha256').update(models.join());
  for (const file of files) hash.update(`\0${file}\0`).update(await readFile(join(dist, file)));
  const version = hash.digest('hex').slice(0, 12);
  for (const file of files) {
    if (!MARKED_TYPES.has(extname(file))) continue;
    const text = await readFile(join(dist, file), 'utf8');
    if (text.includes(VERSION_MARK)) await writeFile(join(dist, file), text.replaceAll(VERSION_MARK, version));
  }
  return version;
}

async function printSizes(files: string[], models: string[]): Promise<void> {
  console.log('File                                         size    gzipped');
  for (const file of files) {
    if (file.endsWith('.map')) continue;
    const bytes = await readFile(join(dist, file));
    const sizes = [bytes.length, gzipSync(bytes).length].map((size) => `${(size / 1000).toFixed(1)} kB`.padStart(11));
    console.log(`${file.padEnd(38)}${sizes.join('')}`);
  }
  let total = 0;
  for (const file of await listFiles()) total += (await stat(join(dist, file))).size;
  console.log(`Models: ${models.join(', ') || 'none, so the page cannot offer the translation into English'}`);
  console.log(`Whole site: ${megabytes(total)}`);
}

const { values } = parseArgs({ options: { models: { type: 'string', multiple: true } } });
const asked = values.models && languageList(values.models).filter((lang) => lang !== 'none');

checkSources();
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await copyPublic();
const models = await copyModels(asked);
for (const entry of ENTRIES) await bundle(entry, models);
await copyEngine();
// The lock file already fixes what is in each model.
const files = (await listFiles()).filter((file) => !isModel(file));
const version = await stampVersion(files, models);
// The translation client stores the large engine file itself, with the models.
const texts = new Set(ENGINE_TEXTS.map((name) => `${ENGINE_FOLDER}/${name}`));
const offline = files.filter((file) => !/\.(?:map|wasm)$|LEGAL\.txt$/.test(file) && !texts.has(file));
await writeFile(join(dist, 'build.json'), `${JSON.stringify({ version, models, files: offline }, null, 2)}\n`);
await printSizes(files, models);
console.log(`Build ${version}`);
