/**
 * Builds version 0.1.0 of the site from its tag, with the build script of
 * that version, so that the browser tests can start from the copy that its
 * visitors were given. Git reads the files without touching the checkout, and
 * they are written to a temporary folder. The build borrows the packages of
 * this checkout through a link, and the link is removed before the folder.
 *
 * Without its models, the build gets a version code of its own. The code is
 * then replaced with that of the last build that version 0.1.0 deployed,
 * since the current site deletes the caches of version 0.1.0 by name.
 */

import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { FIRST_VERSION_CACHES, SITE_CACHE_PREFIX } from '../src/app/offline-copy.ts';

const root = resolve(import.meta.dirname, '..');
const TAG = 'v0.1.0';
/** What that build reads. The models stay out, as in a build with --models none. */
const PATHS = ['package.json', 'models.lock.json', 'scripts', 'src', 'public', 'vendor'];
/** The version code of the last build that version 0.1.0 deployed. */
const DEPLOYED = FIRST_VERSION_CACHES.at(-1)!.slice(SITE_CACHE_PREFIX.length);

export interface FirstVersion {
  /** The built site, to be served below /stillsays/. */
  dist: string;
  /** The code that the build gave the site, which also names its cache. */
  version: string;
  remove(): void;
}

function git(args: string[], input?: Buffer): Buffer {
  try {
    return execFileSync('git', args, { cwd: root, input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (error) {
    // A shallow clone has no tags unless they are fetched.
    throw new Error(`git ${args[0]} could not read ${TAG}. Fetch the tag with 'git fetch origin tag ${TAG}'.`, { cause: error });
  }
}

/** Every file below the paths, with the object that holds it. */
function listFiles(): { path: string; object: string }[] {
  const lines = git(['ls-tree', '-r', '-z', TAG, '--', ...PATHS]).toString('utf8').split('\0').filter(Boolean);
  return lines.flatMap((line) => {
    const [info = '', path = ''] = line.split('\t');
    const [, type, object = ''] = info.split(' ');
    return type === 'blob' ? [{ path, object }] : [];
  });
}

/** Writes the files with a single call to git, which sends each object after a line that gives its size. */
function writeFiles(folder: string, files: { path: string; object: string }[]): void {
  const objects = git(['cat-file', '--batch'], Buffer.from(files.map(({ object }) => `${object}\n`).join('')));
  let at = 0;
  for (const { path, object } of files) {
    const end = objects.indexOf(0x0a, at);
    const [found, , size] = objects.toString('latin1', at, end).split(' ');
    if (found !== object) throw new Error(`git did not return ${path} from ${TAG}`);
    const start = end + 1;
    at = start + Number(size) + 1;
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), objects.subarray(start, start + Number(size)));
  }
}

/** Puts the code of the deployed build wherever the build wrote its own. The bytes are read as Latin-1, so that every other byte stays as it was. */
function restamp(dist: string, built: string): void {
  for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    const text = readFileSync(file, 'latin1');
    if (text.includes(built)) writeFileSync(file, text.replaceAll(built, DEPLOYED), 'latin1');
  }
}

export function buildFirstVersion(): FirstVersion {
  const folder = mkdtempSync(join(tmpdir(), 'stillsays-0.1.0-'));
  const modules = join(folder, 'node_modules');
  const remove = (): void => {
    try {
      if (lstatSync(modules, { throwIfNoEntry: false })) unlinkSync(modules);
    } catch {
      // If the link cannot be removed, the folder stays, since deleting it could reach the packages.
      return;
    }
    rmSync(folder, { recursive: true, force: true });
  };
  try {
    writeFiles(folder, listFiles());
    symlinkSync(join(root, 'node_modules'), modules, 'junction');
    execFileSync(process.execPath, ['scripts/build.ts', '--models', 'none'], { cwd: folder, stdio: 'pipe' });
    const dist = join(folder, 'dist');
    const { version } = JSON.parse(readFileSync(join(dist, 'build.json'), 'utf8')) as { version: string };
    restamp(dist, version);
    return { dist, version: DEPLOYED, remove };
  } catch (error) {
    remove();
    throw error;
  }
}
