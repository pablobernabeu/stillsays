/**
 * The test on invented letters and leaflets (bench/data/letters.json). Each
 * letter is read whole, as the page would read two pasted texts, first as it
 * is and then with one error planted at a time.
 *
 * Where the reader cuts both texts into the same blocks and sentences, as in
 * 46 of the 48 letters, the two sides share their numbers, so the place of an
 * error is known on both, and errors are planted in those letters only. The
 * other letters number their sides apart, as the rewrites do, and count only
 * towards the findings on correct text.
 *
 * Besides the usual kinds of error, a passage is left out of the translation
 * where letters have parts that ordinary prose lacks: the greeting, the
 * sign-off, the job title under the name, a row of a table, and the sentence
 * next to the greeting, the sign-off or a table.
 *
 *   node bench/letter-run.ts                      all languages, rules and, where a model exists, the English version
 *   node bench/letter-run.ts es --layer rules
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { segment } from '../src/engine/index.ts';
import type { CheckId, DocumentInput, LangCode, Warning } from '../src/engine/types.ts';
import { readText } from '../src/readers/index.ts';
import { modelFor } from '../src/translate/models.ts';
import { root } from '../scripts/models.ts';
import { cacheFolder } from './corpora.ts';
import { write, type PairedDocument, type Paragraph } from './documents.ts';
import { countIntact, judge, ranChecks, read, type Reading, type Setting } from './measure.ts';
import { changeAnyEmail, changeAnyLink } from './edits.ts';
import { plant, spareSentences, type ErrorKind, type Planted } from './plant.ts';
import { engineChecksum, LAYERS, saveJson, tally, type ErrorCount, type Layer, type PlantedLog } from './results.ts';
import { paragraphsOf } from './rewrites.ts';
import { kindsFor, MOST_PLANTED } from './translation-run.ts';
import { modelChecksum, openTranslator } from './translations.ts';

interface Letter {
  lang: LangCode;
  id: string;
  kind: string;
  english: string;
  translation: string;
}

export interface LetterDocument extends PairedDocument {
  /** What kind of letter or leaflet it is. */
  kind: string;
  /** Both sides were cut into the same blocks and sentences, so they share their numbers. */
  shared: boolean;
  /** The English text as written, for the rows of its tables. */
  english: string;
}

export const LETTER_LANGUAGES: LangCode[] = ['es', 'fr', 'pl', 'ar', 'hi', 'ur'];

/** The sentences of the side that was numbered apart start here. */
export const APART = 10_000;

export const shapeOf = (input: DocumentInput): string => {
  const segments = segment(input);
  return input.blocks.map(({ kind }, index) => `${kind}${segments.filter(({ block }) => block === index).length}`).join(' ');
};

export function letterDocuments(lang: LangCode): LetterDocument[] {
  const { letters } = JSON.parse(readFileSync(resolve(root, 'bench/data/letters.json'), 'utf8')) as { letters: Letter[] };
  return letters
    .filter((letter) => letter.lang === lang)
    .map(({ id, kind, english, translation }) => {
      const [original, other] = [readText(english, 'en'), readText(translation, lang)];
      const shared = shapeOf(original) === shapeOf(other);
      return {
        name: id, corpus: 'letters', kind, shared, english,
        original: paragraphsOf(original, 0),
        other: paragraphsOf(other, shared ? 0 : APART),
      };
    });
}

// Parts of a letter -------------------------------------------------------------------------

const GREETING = /^(?:dear|to whom it may concern|hello|hi)\b/i;
const SIGN_OFF = /^(?:yours (?:sincerely|faithfully|truly)|(?:with )?(?:kind|best|warm|many) (?:regards|wishes|thanks)|regards|thank you)\b[\s\S]{0,12}$/i;
/** A line under the name: short, with no figure, address or full stop at the end. */
const isTitle = (text: string): boolean => text.split(/\s+/).length <= 8 && !/[\p{Nd}@]|https?:|www\./u.test(text) && !/[.!?]$/.test(text);

type Part = 'greeting' | 'sign-off' | 'job-title' | 'table-row' | 'beside-greeting' | 'beside-sign-off' | 'beside-table';

/** The English sentences, in order, with the kind of block each stands in. */
const unitsOf = (paragraphs: readonly Paragraph[]) =>
  paragraphs.flatMap(({ kind, units }) => units.map((unit) => ({ ...unit, block: kind })));

/** The rows of the tables in a letter, as numbers of units. A row is one line of the text with tabs between its cells. */
function tableRows(document: LetterDocument): number[][] {
  const widths = document.english.split('\n').filter((line) => line.includes('\t')).map((line) => line.split('\t').filter((cell) => cell.trim()).length);
  const cells = unitsOf(document.original).filter(({ block }) => block === 'table-cell');
  // A cell of more than one sentence would upset the count, so such tables are left alone.
  const cellBlocks = document.original.filter(({ kind }) => kind === 'table-cell');
  if (cellBlocks.some(({ units }) => units.length !== 1) || widths.reduce((sum, width) => sum + width, 0) !== cells.length) return [];
  const rows: number[][] = [];
  let at = 0;
  for (const width of widths) {
    rows.push(cells.slice(at, at + width).map(({ id }) => id));
    at += width;
  }
  return rows;
}

/** The places where a passage is left out, by part of the letter. */
export function partsOf(document: LetterDocument): Record<Part, number[][]> {
  const units = unitsOf(document.original);
  const parts: Record<Part, number[][]> = {
    greeting: [], 'sign-off': [], 'job-title': [], 'table-row': [], 'beside-greeting': [], 'beside-sign-off': [], 'beside-table': [],
  };
  const prose = (index: number): boolean => units[index] !== undefined && units[index]!.block !== 'table-cell';
  units.forEach(({ id, text }, index) => {
    if (GREETING.test(text)) {
      parts.greeting.push([id]);
      if (prose(index + 1)) parts['beside-greeting'].push([units[index + 1]!.id]);
    }
    if (SIGN_OFF.test(text) && text.split(/\s+/).length <= 5) {
      parts['sign-off'].push([id]);
      if (prose(index - 1)) parts['beside-sign-off'].push([units[index - 1]!.id]);
      const title = units[index + 2];
      if (title && isTitle(title.text)) parts['job-title'].push([title.id]);
    }
  });
  const rows = tableRows(document);
  parts['table-row'].push(...rows);
  // The sentences just before and just after each table.
  const tables: number[][] = [];
  for (const row of rows) {
    const last = tables.at(-1);
    const start = units.findIndex(({ id }) => id === row[0]);
    if (last && units.findIndex(({ id }) => id === last.at(-1)) === start - 1) last.push(...row);
    else tables.push([...row]);
  }
  for (const table of tables) {
    const [first, last] = [units.findIndex(({ id }) => id === table[0]), units.findIndex(({ id }) => id === table.at(-1))];
    if (prose(first - 1)) parts['beside-table'].push([units[first - 1]!.id]);
    if (prose(last + 1)) parts['beside-table'].push([units[last + 1]!.id]);
  }
  return parts;
}

const PART_KINDS: (ErrorKind & { part: Part })[] = (
  ['greeting', 'sign-off', 'job-title', 'table-row', 'beside-greeting', 'beside-sign-off', 'beside-table'] as const
).map((part): ErrorKind & { part: Part } => ({ id: `${part}-dropped`, check: 'passage', caughtBy: ['passage'], sides: ['other'], passage: 'paragraph-dropped', part }));

/** The letter with the given sentences left out of the translation. Letters numbered apart are not used. */
function withoutParts(document: LetterDocument, kind: ErrorKind, ids: number[]): Planted {
  const gone = document.other.flatMap(({ units }) => units.filter(({ id }) => ids.includes(id)));
  return {
    ...document,
    other: document.other.map((paragraph) => ({ ...paragraph, units: paragraph.units.filter(({ id }) => !ids.includes(id)) })).filter(({ units }) => units.length > 0),
    kind, side: 'other', units: ids, from: gone.map(({ text }) => text).join(' '), to: '',
  };
}

/** The letters have addresses of their own, so these are changed and none are added. */
export const withLetterAddresses = (kind: ErrorKind): ErrorKind =>
  kind.id === 'link-changed' ? { ...kind, edit: changeAnyLink } : kind.id === 'email-changed' ? { ...kind, edit: changeAnyEmail } : kind;

// The run ------------------------------------------------------------------------------------

export interface LetterResult {
  lang: LangCode;
  layer: Layer;
  date: string;
  engine: string;
  model?: string;
  /** Sentences that the model translated in this run. */
  translated?: number;
  most: number;
  letters: number;
  /** Letters whose two sides were cut alike, so that errors could be placed on both. */
  shared: number;
  checks: CheckId[];
  intact: ReturnType<typeof countIntact>;
  /** Warnings about the documents as a whole, on correct text, by kind. */
  warnings: Record<string, number>;
  errors: ErrorCount[];
}

export const letterPath = (lang: LangCode, layer: Layer, about = ''): string =>
  resolve(cacheFolder, 'results', 'letters', `${lang}-${layer}${about && `-${about}`}.json`);

export async function runLetters(lang: LangCode, layer: Layer, most = MOST_PLANTED): Promise<LetterResult> {
  const documents = letterDocuments(lang);
  const translator = layer === 'back-translation' ? await openTranslator(lang) : undefined;
  const setting: Setting = { lang, mode: 'translation', ...(translator ? { toEnglish: (text) => translator.translate(text) } : {}) };
  try {
    const otherSentences = (document: Pick<PairedDocument, 'other'>): string[] => segment(write(document.other, lang).input).map(({ text }) => text);
    if (translator) await translator.ensure(documents.flatMap(otherSentences));
    const readings = new Map<string, Reading>(documents.map((document) => [document.name, read(document, setting)]));
    const ran = ranChecks([...readings.values()][0]!.comparison.checks);
    const warnings: Record<string, number> = {};
    for (const { comparison } of readings.values()) for (const { kind } of comparison.warnings as Warning[]) warnings[kind] = (warnings[kind] ?? 0) + 1;

    // Errors that need a partner on the other side go only into letters whose sides share their numbers.
    const shared = documents.filter(({ shared: alike }) => alike);
    const spare = spareSentences(documents, ({ name }) => name);
    const planted: Planted[] = [];
    for (const kind of kindsFor(layer, ran, lang).map(withLetterAddresses)) {
      for (const side of kind.sides) planted.push(...plant(kind, side, shared, { lang, spare }, most, `letters/${lang}`));
    }
    if (ran.includes('passage')) {
      for (const kind of PART_KINDS) {
        for (const document of shared) for (const ids of partsOf(document)[kind.part]) planted.push(withoutParts(document, kind, ids));
      }
    }
    if (translator) await translator.ensure(planted.flatMap(otherSentences));

    const errors = new Map<string, ErrorCount>();
    const log: PlantedLog[] = [];
    for (const error of planted) {
      const before = readings.get(error.name)!;
      // Both sides share their numbers here, so a sentence left out stands for the same one in the original.
      const caught = judge(error, before, setting);
      tally(errors, { error: error.kind.id, check: error.kind.check, side: error.side, corpus: 'letters', ...(error.label ? { label: true } : {}) }, caught, error.kind.note !== undefined);
      log.push({ error: error.kind.id, side: error.side, document: error.name, units: error.units, from: error.from, to: error.to, ...(error.label ? { label: true } : {}), ...caught });
    }
    const result: LetterResult = {
      lang, layer, date: new Date().toISOString().slice(0, 10), engine: engineChecksum(),
      ...(translator ? { model: modelChecksum(lang), translated: translator.fresh } : {}),
      most, letters: documents.length, shared: shared.length, checks: ran,
      intact: countIntact([...readings.values()]), warnings, errors: [...errors.values()],
    };
    saveJson(letterPath(lang, layer), result);
    saveJson(letterPath(lang, layer, 'planted'), log);
    return result;
  } finally {
    await translator?.close();
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { layer: { type: 'string' }, most: { type: 'string' } },
  });
  const languages = positionals.length > 0 ? positionals : LETTER_LANGUAGES;
  const layers = values.layer ? [values.layer as Layer] : LAYERS;
  const results: LetterResult[] = [];
  for (const layer of layers) {
    for (const lang of languages) {
      if (layer === 'back-translation' && !modelFor(lang)) continue;
      const start = performance.now();
      const result = await runLetters(lang, layer, values.most ? Number(values.most) : MOST_PLANTED);
      results.push(result);
      const { sentences, checks } = result.intact;
      const flags = Object.entries(checks).map(([check, { flags: all, strongFlags }]) => `${check} ${strongFlags}+${all - strongFlags}`).join(', ');
      const caught = result.errors.reduce((sum, { caught: hits }) => sum + hits, 0);
      const total = result.errors.reduce((sum, { planted: count }) => sum + count, 0);
      console.log(`${lang} ${layer}: ${sentences} sentences; main+hints ${flags}; warnings ${JSON.stringify(result.warnings)}; caught ${caught}/${total}; ${((performance.now() - start) / 1000).toFixed(0)} s`);
    }
  }
}
