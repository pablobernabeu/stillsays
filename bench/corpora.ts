/**
 * Fetches the corpora into the ignored folder .cache and reads their rows.
 * Addresses, sizes and checksums are pinned in data/corpora.json, and a file
 * that does not match is refused. WMT24++ is fetched when a run first needs
 * it, by `node bench/run.ts --split confirmation`.
 *
 *   node bench/corpora.ts            fetch FLORES-200, NTREX-128 and TICO-19 and describe them
 *   node bench/corpora.ts es ur      these languages only
 */

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { LangCode } from '../src/engine/types.ts';
import { download, languageList, root, sha256, writeWhole } from '../scripts/models.ts';
import { readTarGz, readZip } from './archives.ts';
import pinned from './data/corpora.json' with { type: 'json' };
import { BENCH_LANGUAGES, benchLanguage } from './languages.ts';

export const cacheFolder = resolve(root, '.cache');

export type CorpusId = 'FLORES-200' | 'NTREX-128' | 'TICO-19' | 'WMT24++';

/** A sentence, or a few short ones, with its human translation. */
export interface Row {
  corpus: CorpusId;
  /** 'dev', 'devtest' or 'test', or the domain in WMT24++. Empty in NTREX-128, which has no parts. */
  part: string;
  /** Position in the published file, counted from 1 without its header. */
  number: number;
  /** The article or page that the row comes from. */
  document: string;
  english: string;
  translation: string;
}

interface PinnedFile {
  path: string;
  bytes: number;
  sha256: string;
}

/** A pinned file from the cache, or fetched into it when it is missing or does not match its checksum. */
export async function fetched(address: string, name: string, expected: { sha256: string }, headers: Record<string, string> = {}): Promise<Uint8Array> {
  const path = resolve(cacheFolder, 'corpora', name);
  if (existsSync(path)) {
    const known = await readFile(path);
    if (sha256(known) === expected.sha256) return known;
  }
  const bytes = await download(address, headers);
  if (sha256(bytes) !== expected.sha256) throw new Error(`${address} does not match its checksum`);
  await writeWhole(path, bytes);
  return bytes;
}

function lines(bytes: Uint8Array): string[] {
  const text = new TextDecoder().decode(bytes);
  return text.replace(/\r?\n$/, '').split(/\r?\n/).map((line) => line.trim());
}

async function ntrexRows(lang: LangCode): Promise<Row[]> {
  const { base, documents, english, translations } = pinned['NTREX-128'];
  const file = (translations as Record<LangCode, PinnedFile>)[lang];
  if (!file) return [];
  const read = async (entry: PinnedFile): Promise<string[]> =>
    lines(await fetched(`${base}/${entry.path}`, `ntrex/${entry.path.split('/').at(-1)}`, entry));
  const [ids, source, target] = [await read(documents), await read(english), await read(file)];
  if (source.length !== target.length || source.length !== ids.length) throw new Error(`NTREX-128 ${lang}: the files differ in length`);
  return source.map((text, index) => ({
    corpus: 'NTREX-128', part: '', number: index + 1, document: ids[index]!, english: text, translation: target[index]!,
  }));
}

let flores: Promise<Map<string, () => Uint8Array>> | undefined;

async function floresRows(lang: LangCode): Promise<Row[]> {
  const { address, sha256: sum } = pinned['FLORES-200'];
  flores ??= fetched(address, 'flores200.tar.gz', { sha256: sum }).then(readTarGz);
  const files = await flores;
  const read = (path: string): string[] => lines(files.get(`flores200_dataset/${path}`)!());
  const { flores: code } = benchLanguage(lang);
  return ['dev', 'devtest'].flatMap((part) => {
    const [source, target] = [read(`${part}/eng_Latn.${part}`), read(`${part}/${code}.${part}`)];
    const pages = read(`metadata_${part}.tsv`).slice(1).map((line) => line.split('\t')[0]!);
    if (source.length !== target.length || source.length !== pages.length) throw new Error(`FLORES-200 ${lang}: the files differ in length`);
    return source.map((text, index): Row => ({
      corpus: 'FLORES-200', part, number: index + 1, document: pages[index]!, english: text, translation: target[index]!,
    }));
  });
}

let tico: Promise<Map<string, () => Uint8Array>> | undefined;

async function ticoRows(lang: LangCode): Promise<Row[]> {
  const { tico: code } = benchLanguage(lang);
  if (code === undefined) return [];
  const { address, sha256: sum } = pinned['TICO-19'];
  tico ??= fetched(address, 'tico19-testset.zip', { sha256: sum }).then(readZip);
  const files = await tico;
  return ['dev', 'test'].flatMap((part) =>
    lines(files.get(`tico19-testset/${part}/${part}.en-${code}.tsv`)!()).slice(1).map((line, index): Row => {
      const [, , source = '', target = '', id = ''] = line.split('\t');
      return {
        corpus: 'TICO-19', part, number: index + 1, document: id.split(':')[0]!, english: source.trim(), translation: target.trim(),
      };
    }),
  );
}

export interface WmtSegment {
  domain: string;
  document_id: string;
  segment_id: number;
  is_bad_source: boolean;
  source: string;
  /** The post-edited reference. */
  target: string;
  /** The reference as WMT24 published it, before post-editing. */
  original_target: string;
}

/** The segments of WMT24++ in one language as the file gives them, without those marked as bad sources and the canary row. */
export async function wmtSegments(lang: LangCode): Promise<WmtSegment[]> {
  const { base, files } = pinned['WMT24++'];
  const file = (files as Record<string, PinnedFile>)[lang];
  if (!file) return [];
  const bytes = await fetched(`${base}/${file.path}`, `wmt24pp/${file.path}`, file);
  return lines(bytes)
    .map((line) => JSON.parse(line) as WmtSegment)
    .filter(({ is_bad_source: bad, domain }) => !bad && domain !== 'canary');
}

/**
 * WMT24++ in one language, with the post-edited reference that the authors
 * recommend. Segments marked as bad sources, and the canary row that guards
 * against training on the set, are left out. Line breaks within a segment
 * become spaces, since each segment stands in a paragraph of the documents.
 */
export async function wmtRows(lang: LangCode): Promise<Row[]> {
  const flat = (text: string): string => text.replace(/\s*\n\s*/g, ' ').trim();
  return (await wmtSegments(lang))
    .map(({ domain, document_id: document, segment_id: number, source, target }): Row => ({
      corpus: 'WMT24++', part: domain, number, document, english: flat(source), translation: flat(target),
    }))
    .filter((row) => row.english !== '' && row.translation !== '');
}

/** Figures, capitalised words and abbreviations in Latin letters. */
function properTokens(text: string): Set<string> {
  const figures = text.normalize('NFKC').replace(/\p{Nd}/gu, (digit) => String(digitValue(digit)));
  return new Set((figures.match(/\d+|[A-Za-z]*[A-Z][A-Za-z]+/g) ?? []).map((token) => token.toLowerCase()));
}

/** The value of a digit in any script, whose digits always stand in one run from zero. */
export function digitValue(digit: string): number {
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (code - zero < 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return code - zero;
}

/** How far the length of a translation may depart from the usual ratio. */
const EXTREME_RATIO = 1.8;

/**
 * Some rows of TICO-19 pair sentences that have nothing to do with each other,
 * because the translated file slipped against the English one. A row is left
 * out when its translation is more than 1.8 times longer or shorter than the
 * length that is usual for the language, and the two sides also share no
 * figure, name or abbreviation. The rule does not look at what the checks say.
 */
export function unrelatedRows(rows: Row[]): Set<Row> {
  const ratio = ({ english, translation }: Row): number => translation.length / Math.max(1, english.length);
  const sorted = rows.map(ratio).sort((a, b) => a - b);
  const usual = sorted[Math.floor(sorted.length / 2)] ?? 1;
  return new Set(
    rows.filter((row) => {
      const departure = ratio(row) / usual;
      if (departure <= EXTREME_RATIO && departure >= 1 / EXTREME_RATIO) return false;
      const theirs = properTokens(row.translation);
      return ![...properTokens(row.english)].some((token) => theirs.has(token));
    }),
  );
}

/** All usable rows of one language. Empty rows and unrelated rows are left out. */
export async function corpusRows(lang: LangCode): Promise<{ rows: Row[]; unrelated: Row[] }> {
  const all = [...(await ntrexRows(lang)), ...(await floresRows(lang))];
  const health = await ticoRows(lang);
  const dropped = unrelatedRows(health);
  return {
    rows: [...all, ...health.filter((row) => !dropped.has(row))].filter((row) => row.english !== '' && row.translation !== ''),
    unrelated: [...dropped],
  };
}

if (import.meta.main) {
  const asked = languageList(process.argv.slice(2));
  for (const { lang, name } of BENCH_LANGUAGES.filter((entry) => asked.length === 0 || asked.includes(entry.lang))) {
    const { rows, unrelated } = await corpusRows(lang);
    const count = (corpus: CorpusId): number => rows.filter((row) => row.corpus === corpus).length;
    console.log(
      `${name.padEnd(17)} FLORES-200 ${count('FLORES-200')}  NTREX-128 ${count('NTREX-128')}  TICO-19 ${count('TICO-19')}`,
      unrelated.length > 0 ? `(${unrelated.length} unrelated rows of TICO-19 left out)` : '',
    );
  }
}
