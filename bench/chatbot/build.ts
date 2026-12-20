/**
 * Writes 60 short pairs of texts for a blind comparison with a general
 * chatbot: tasks.json without the answers and key.json with them. Two thirds
 * of the pairs carry one planted error and one third are intact.
 *
 *   node bench/chatbot/build.ts
 *
 * Both files quote FLORES-200 and GOV.UK and are shared under CC BY-SA 4.0,
 * as README.md says. The same seeds write the same files again.
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { LangCode } from '../../src/engine/types.ts';
import { benchLanguage } from '../languages.ts';
import { corpusRows, type Row } from '../corpora.ts';
import { grouped, pairDocument, type PairedDocument, type Paragraph } from '../documents.ts';
import { read } from '../measure.ts';
import { ADDED_UNIT, ERROR_KINDS, placesFor, plantAt, spareSentences, type Planted, type Planter } from '../plant.ts';
import { randomFrom, type Random } from '../random.ts';
import { rewriteDocuments } from '../rewrites.ts';
import { splitOf } from '../splits.ts';
import { folder, type KeyFile, type PlantedError, type Task, type TaskFile } from './items.ts';

const LANGUAGES: LangCode[] = ['es', 'pl', 'ur', 'ar', 'hi'];
const PAIRS = 10;
const SHORTEST = 8;
const LONGEST = 15;

/** One entry for each pair, so that the six sets hold 40 errors of mixed kinds. */
const TRANSLATION_PLAN: (string | null)[][] = [
  ['digit-changed', 'negation-removed', 'sentence-dropped', 'month-changed', 'negation-added', 'factor-of-ten', 'sentence-added', null, null, null],
  ['number-replaced', 'negation-removed', 'sentence-dropped', 'year-changed', 'negation-added', 'digits-swapped', null, null, null, null],
  ['digit-changed', 'negation-removed', 'sentence-dropped', 'day-changed', 'number-word-replaced', 'negation-added', 'sentence-added', null, null, null],
  ['number-replaced', 'negation-removed', 'sentence-dropped', 'month-changed', 'negation-added', 'factor-of-ten', null, null, null, null],
  ['digit-changed', 'negation-removed', 'sentence-dropped', 'year-changed', 'negation-added', 'digits-swapped', 'sentence-added', null, null, null],
];
const REWRITE_PLAN: (string | null)[] = [
  'must-to-should', 'digit-changed', 'negation-removed', 'will-to-may', 'sentence-dropped', 'must-to-may', 'month-changed', null, null, null,
];

interface Item {
  source: string;
  lang: LangCode;
  document: PairedDocument;
  planted: Planted | undefined;
}

/** Whole articles of the final test, put together to 8 to 15 rows. No article is used twice. */
function shortTexts(rows: readonly Row[], offset: number): Row[][] {
  const articles = grouped(rows, ({ document }) => document);
  const order = randomFrom('chatbot/articles').sample(articles, Infinity).filter((_, index) => index % LANGUAGES.length === offset);
  const texts: Row[][] = [];
  let open: Row[] = [];
  for (const article of order) {
    if (open.length + article.length > LONGEST) continue;
    open = [...open, ...article];
    if (open.length >= SHORTEST) {
      texts.push(open);
      open = [];
    }
  }
  return texts;
}

function tryPlanting(error: string, document: PairedDocument, planter: Planter, random: Random): Planted | undefined {
  const kind = ERROR_KINDS.find(({ id }) => id === error)!;
  // The second text carries the error wherever the edit is possible there.
  const sides = document.corpus === 'GOV.UK' || kind.sides.includes('other') ? (['other'] as const) : kind.sides;
  for (const side of sides) {
    for (const place of random.sample(placesFor(kind, side, [document]), Infinity)) {
      const planted = plantAt(kind, place, planter, random);
      if (planted) return planted;
    }
  }
  return undefined;
}

/** Gives each planned error to the first text that can hold it, and the rest stay intact. */
function assign(plan: readonly (string | null)[], lang: LangCode, documents: readonly PairedDocument[], planter: Planter, seed: string): Item[] {
  const random = randomFrom(seed);
  const free = [...documents];
  const items = plan.filter((error) => error !== null).map((error): Item => {
    for (const document of free) {
      const planted = tryPlanting(error, document, planter, random);
      if (!planted) continue;
      free.splice(free.indexOf(document), 1);
      return { source: document.name, lang, document, planted };
    }
    throw new Error(`no text of '${lang}' can hold '${error}'`);
  });
  const intact = random.sample(free, plan.length - items.length);
  return [...items, ...intact.map((document): Item => ({ source: document.name, lang, document, planted: undefined }))];
}

const MARKS: Partial<Record<Paragraph['kind'], string>> = { heading: '## ', 'list-item': '- ' };

function plainText(paragraphs: readonly Paragraph[]): string {
  return paragraphs
    .filter(({ units }) => units.length > 0)
    .map(({ kind, units }) => `${MARKS[kind] ?? ''}${units.map(({ text }) => text).join(' ')}`)
    .join('\n\n');
}

const textOf = (paragraphs: readonly Paragraph[], ids: readonly number[]): string =>
  paragraphs.flatMap(({ units }) => units.filter(({ id }) => ids.includes(id)).map(({ text }) => text)).join(' ');

/** The sentences on both sides that the error set at odds. */
function describe({ document, planted }: Item): PlantedError | null {
  if (!planted) return null;
  let partners = planted.units;
  if (document.corpus === 'GOV.UK') {
    const { comparison, units } = read(document, { lang: 'en', mode: 'rewrite' });
    partners = comparison.pairs
      .filter((pair) => pair.other.some((id) => units.other[id]!.some((unit) => planted.units.includes(unit))))
      .flatMap((pair) => pair.original.flatMap((id) => units.original[id]!));
  }
  return {
    error: planted.kind.id, side: planted.side, from: planted.from, to: planted.to,
    sentences: {
      original: planted.units.includes(ADDED_UNIT) ? '' : textOf(planted.original, partners),
      other: textOf(planted.other, planted.units),
    },
  };
}

const items: Item[] = [];
for (const [index, lang] of LANGUAGES.entries()) {
  const rows = (await corpusRows(lang)).rows.filter((row) => splitOf(row) === 'final' && row.corpus === 'FLORES-200');
  const documents = shortTexts(rows, index).map((text) => pairDocument(text, `chatbot/${lang}/${text[0]!.part}/${text[0]!.number}`));
  const planter = { lang, spare: spareSentences(documents, ({ name }) => name) };
  items.push(...assign(TRANSLATION_PLAN[index]!, lang, documents, planter, `chatbot/${lang}`));
}

// One rewrite of each passage at most, and not the longest passages.
const rewrites = randomFrom('chatbot/rewrites').sample(rewriteDocuments('final'), Infinity);
const oneEach = grouped(rewrites, ({ passage }) => passage).map(([first]) => first!);
const short = oneEach.filter(({ other }) => other.flatMap(({ units }) => units).length <= LONGEST + 5);
items.push(...assign(REWRITE_PLAN, 'en', short, { lang: 'en', spare: () => [] }, 'chatbot/rewrite'));

if (items.length !== (LANGUAGES.length + 1) * PAIRS) throw new Error(`${items.length} pairs were built`);

const shuffled = randomFrom('chatbot/order').sample(items, Infinity);
const name = (index: number): string => `t${String(index + 1).padStart(2, '0')}`;
const tasks = shuffled.map(({ lang, document, planted }, index): Task => ({
  id: name(index),
  mode: lang === 'en' ? 'rewrite' : 'translation',
  lang,
  original: plainText((planted ?? document).original),
  other: plainText((planted ?? document).other),
}));
const taskFile: TaskFile = {
  about:
    'Pairs of short texts for a blind comparison. Do not say how many pairs hold an error. Claude Sonnet 5.5 was given ten pairs in each request, with the instruction to treat every pair as if it were the only one (README.md). ' +
    `Languages: ${LANGUAGES.map((lang) => `${lang} is ${benchLanguage(lang).name}`).join(', ')}. ` +
    'English texts are from FLORES-200 (CC BY-SA 4.0), with their published translations, and from GOV.UK (Open Government Licence v3.0).',
  questions: {
    translation:
      'The second text is a translation of the first into {language}. Compare them. List every place where the meaning differs in a way that matters to a reader, such as a number, a date, a negation, or something left out or added. Ignore style.',
    rewrite:
      'The second text is a rewritten version of the first. Compare them. List every place where the meaning differs in a way that matters to a reader, such as a number, a date, an obligation, a negation, or something left out or added. Ignore style.',
  },
  answerFormat:
    'Answer with JSON only: {"differences": [{"original": "words quoted from the first text", "other": "words quoted from the second text", "reason": "what differs"}]}. ' +
    'Leave a quotation empty when the passage exists on one side only. If nothing differs, answer {"differences": []}.',
  saveAs:
    'Save all answers in this folder as answers-NAME.json, in the form {"by": "name and version of the chatbot", "date": "YYYY-MM-DD", "settings": "what was set", "answers": [{"id": "t01", "differences": [...]}]}. Then run node bench/chatbot/score.ts.',
  tasks,
};
const keyFile: KeyFile = {
  about: 'Answers to tasks.json. Do not show them to whoever collects the answers.',
  key: shuffled.map((item, index) => ({ id: name(index), source: item.source, planted: describe(item) })),
};
const write = (file: string, value: unknown): void => writeFileSync(resolve(folder, file), `${JSON.stringify(value, null, 1)}\n`);
write('tasks.json', taskFile);
write('key.json', keyFile);
console.log(`${tasks.length} pairs, ${keyFile.key.filter(({ planted }) => planted).length} with an error`);
