/**
 * Builds whole documents from the rows of a corpus. The engine gets what the
 * page would get, two texts in paragraphs, and has to find out by itself which
 * sentences belong together. The benchmark remembers where each row stands, so
 * that it can tell whether a finding points to the right place.
 */

import type { BlockKind, DocumentInput, LangCode, Segment } from '../src/engine/types.ts';
import type { Row } from './corpora.ts';
import { randomFrom } from './random.ts';

/** A stretch of text that can be changed or left out, usually one sentence. */
export interface Unit {
  /** The same on both sides of a translation. */
  id: number;
  text: string;
}

export interface Paragraph {
  kind: BlockKind;
  units: Unit[];
}

export interface PairedDocument {
  name: string;
  corpus: string;
  original: Paragraph[];
  other: Paragraph[];
}

/** Entries with the same key, in the order in which they first appear. */
export function grouped<T>(list: readonly T[], keyOf: (entry: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const entry of list) {
    const known = groups.get(keyOf(entry));
    if (known) known.push(entry);
    else groups.set(keyOf(entry), [entry]);
  }
  return [...groups.values()];
}

/** Sentences of a document, about the length of a two-page letter. */
const LETTER = 40;

/**
 * The sentences that a row counts for. A row of WMT24++ is often a whole
 * paragraph, so its sentences are counted by their final marks there. Every
 * other corpus counts a row as one, as before.
 */
const weightOf = (row: Row): number =>
  row.corpus === 'WMT24++' ? Math.max(1, (row.english.match(/[.!?…](?=["'”’)\]]*(?:\s|$))/gu) ?? []).length) : 1;
const weight = (rows: readonly Row[]): number => rows.reduce((sum, row) => sum + weightOf(row), 0);
/** Pieces shorter than this say little about a document. */
const SHORTEST = 6;
const LONGEST_PARAGRAPH = 4;

/**
 * Cuts the rows into documents of about 40. A news story or a health page is
 * one document, or several when it is long. The articles of FLORES-200 have
 * only two to seven rows each, so whole articles are put one after the other,
 * like the items of a newsletter.
 */
export function groupRows(rows: readonly Row[]): Row[][] {
  const articles: Row[][] = [];
  for (const row of rows) {
    const last = articles.at(-1);
    const first = last?.[0];
    if (last && first && first.corpus === row.corpus && first.part === row.part && first.document === row.document) last.push(row);
    else articles.push([row]);
  }
  const documents: Row[][] = [];
  for (const article of articles) {
    const last = documents.at(-1);
    const first = article[0]!;
    if (first.corpus === 'WMT24++') {
      // Short posts and stories of one domain follow each other, as in a newsletter.
      const joins = last?.[0]!.corpus === 'WMT24++' && last[0]!.part === first.part && weight(last) + weight(article) <= LETTER;
      if (joins) last.push(...article);
      else {
        documents.push([]);
        for (const row of article) {
          if (documents.at(-1)!.length > 0 && weight(documents.at(-1)!) + weightOf(row) > LETTER) documents.push([]);
          documents.at(-1)!.push(row);
        }
      }
      continue;
    }
    const joins = first.corpus === 'FLORES-200' && last?.[0]!.corpus === 'FLORES-200' && last.length + article.length <= LETTER;
    if (joins) last.push(...article);
    else for (let at = 0; at < article.length; at += LETTER) documents.push(article.slice(at, at + LETTER));
  }
  return documents.filter((document) => (document[0]?.corpus === 'WMT24++' ? weight(document) : document.length) >= SHORTEST);
}

/** A title or a label, which would not stand in the middle of a paragraph. */
const OPEN_END = /[^.!?…։।॥۔؟。！？|"'”’»)\]]$/u;

/** Paragraphs of one to four rows that do not run from one article into the next. */
export function pairDocument(rows: readonly Row[], seed: string): PairedDocument {
  const random = randomFrom(`layout/${seed}`);
  const paragraphs: number[][] = [];
  let room = 0;
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    const breaks = !previous || previous.document !== row.document || OPEN_END.test(previous.english) || OPEN_END.test(row.english);
    if (breaks || room === 0) {
      paragraphs.push([index]);
      room = random.below(LONGEST_PARAGRAPH);
    } else {
      paragraphs.at(-1)!.push(index);
      room--;
    }
  });
  const side = (text: (row: Row) => string): Paragraph[] =>
    paragraphs.map((ids) => ({ kind: 'paragraph', units: ids.map((id) => ({ id, text: text(rows[id]!) })) }));
  const first = rows[0]!;
  return {
    name: `${first.corpus}${first.part && ` ${first.part}`} ${first.number}-${rows.at(-1)!.number}`,
    corpus: first.corpus,
    original: side((row) => row.english),
    other: side((row) => row.translation),
  };
}

export interface Written {
  input: DocumentInput;
  /** Where the units stand in each block. */
  places: { id: number; start: number; end: number }[][];
}

/** Chinese runs on without spaces. */
const UNSPACED = new Set<LangCode>(['zh']);

/** Writes the paragraphs out as the blocks of a file. Empty paragraphs vanish. */
export function write(paragraphs: readonly Paragraph[], lang: LangCode): Written {
  const join = UNSPACED.has(lang) ? '' : ' ';
  const filled = paragraphs.filter(({ units }) => units.length > 0);
  return {
    input: {
      lang,
      blocks: filled.map(({ kind, units }) => ({ kind, text: units.map(({ text }) => text).join(join) })),
    },
    places: filled.map(({ units }) => {
      let at = 0;
      return units.map(({ id, text }) => {
        const place = { id, start: at, end: at + text.length };
        at = place.end + join.length;
        return place;
      });
    }),
  };
}

/** The units that each segment of a written document was cut from. */
export function unitsOfSegments({ input, places }: Written, segments: readonly Segment[]): number[][] {
  // Segments come in order, so each is looked for after the one before it.
  let block = -1;
  let reached = 0;
  return segments.map((segment) => {
    if (segment.block !== block) [block, reached] = [segment.block, 0];
    const start = input.blocks[block]!.text.indexOf(segment.text, reached);
    const end = start + segment.text.length;
    reached = end;
    return places[block]!.filter((place) => place.start < end && place.end > start).map(({ id }) => id);
  });
}
