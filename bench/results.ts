/** Saved results of the runs, one file for each language, layer and split. */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { CheckId, LangCode } from '../src/engine/types.ts';
import { root, sha256 } from '../scripts/models.ts';
import { cacheFolder } from './corpora.ts';
import type { IntactCount } from './measure.ts';
import type { Side } from './plant.ts';
import type { Split } from './splits.ts';

/** With the rules alone, or with the English version as well. */
export type Layer = 'rules' | 'back-translation';

export const LAYERS: Layer[] = ['rules', 'back-translation'];

export interface ErrorCount {
  error: string;
  check: CheckId;
  side: Side;
  corpus: string;
  planted: number;
  caught: number;
  /** Caught by a strong finding. */
  strong: number;
  /** Caught by a finding with the note that the kind expects. Kinds planted since 0.2.0 only. */
  noted?: number;
  /**
   * The errors of this entry fell on the label of a list item, which the
   * engine leaves alone on purpose. They are counted apart since 0.2.0.
   */
  label?: true;
}

/** One judged error, kept so that two versions of the rules can be compared on the same errors. */
export interface PlantedLog {
  error: string;
  side: Side;
  document: string;
  units: number[];
  from: string;
  to: string;
  label?: true;
  caught: boolean;
  strong: boolean;
  noted: boolean;
}

/** Adds one judged error to the count of its kind, side, corpus and place. */
export function tally(
  counts: Map<string, ErrorCount>,
  { error, check, side, corpus, label }: Pick<ErrorCount, 'error' | 'check' | 'side' | 'corpus' | 'label'>,
  { caught, strong, noted }: { caught: boolean; strong: boolean; noted: boolean },
  withNote: boolean,
): void {
  const name = [error, side, corpus, label ? 'label' : ''].join('/');
  const count = counts.get(name) ?? {
    error, check, side, corpus, planted: 0, caught: 0, strong: 0, ...(withNote ? { noted: 0 } : {}), ...(label ? { label } : {}),
  };
  counts.set(name, count);
  count.planted++;
  if (caught) count.caught++;
  if (strong) count.strong++;
  if (noted && count.noted !== undefined) count.noted++;
}

export interface LanguageResult {
  lang: LangCode;
  layer: Layer;
  split: Split;
  date: string;
  /** Checksum of every file in src/engine, so that results of different rules are never mixed. */
  engine: string;
  /** Most errors planted of one kind on one side. */
  most?: number;
  model?: string;
  /** Sentences that the model translated in this run, as opposed to those taken from the cache. */
  translated?: number;
  checks: CheckId[];
  intact: ({ corpus: string } & IntactCount)[];
  /** The same for texts that were given web and email addresses. */
  addressed?: IntactCount;
  pairs: { pairs: number; right: number };
  errors: ErrorCount[];
}

function filesUnder(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
    .map((entry) => resolve(entry.parentPath, entry.name))
    .sort();
}

export function engineChecksum(): string {
  // Line endings differ between computers and change nothing.
  const all = filesUnder(resolve(root, 'src/engine')).map((file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
  return sha256(new TextEncoder().encode(all.join('\0'))).slice(0, 16);
}

export function saveJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 1)}\n`);
}

export const resultPath = (split: Split, lang: LangCode, layer: Layer, about = ''): string =>
  resolve(cacheFolder, 'results', split, `${lang}-${layer}${about && `-${about}`}.json`);

export function savedResult(split: Split, lang: LangCode, layer: Layer): LanguageResult | undefined {
  const path = resultPath(split, lang, layer);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as LanguageResult) : undefined;
}
