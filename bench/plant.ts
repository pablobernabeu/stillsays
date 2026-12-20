/**
 * Plants one error at a time in a pair of documents. The rest of the text
 * stays as it was, so that a new finding in the right place can only come
 * from the planted error.
 */

import type { CheckId, FindingNote, LangCode } from '../src/engine/types.ts';
import type { PairedDocument, Paragraph, Unit } from './documents.ts';
import * as edits from './edits.ts';
import type { Edit, Partner, SentenceEdit } from './edits.ts';
import { randomFrom, type Random } from './random.ts';

export type Side = 'original' | 'other';

export interface ErrorKind {
  id: string;
  /** The check that the error is filed under. */
  check: CheckId;
  /** Findings of these checks count as a catch, since a figure may stand in a date. */
  caughtBy: CheckId[];
  /** The sides that can be changed. In a translation the original is English. */
  sides: Side[];
  edit?: SentenceEdit;
  /** For errors that concern whole passages. */
  passage?: 'sentence-dropped' | 'paragraph-dropped' | 'sentence-added';
  /** Two neighbouring sentences exchange a figure each. */
  exchange?: true;
  only?: 'rewrite';
  /** The note that the check meant for this error gives, counted apart from other catches. */
  note?: FindingNote;
  /** The version of the engine whose evaluation first planted this kind. */
  since?: string;
  /** Planted only where the word list of the other language has limits or weekdays. */
  needs?: 'limits' | 'weekdays';
}

const FIGURES: CheckId[] = ['number', 'date', 'time'];

export const ERROR_KINDS: ErrorKind[] = [
  { id: 'digit-changed', check: 'number', caughtBy: FIGURES, sides: ['other'], edit: edits.changeDigit },
  { id: 'digits-swapped', check: 'number', caughtBy: FIGURES, sides: ['other'], edit: edits.swapDigits },
  { id: 'factor-of-ten', check: 'number', caughtBy: FIGURES, sides: ['other'], edit: edits.shiftByTen },
  { id: 'number-replaced', check: 'number', caughtBy: FIGURES, sides: ['other'], edit: edits.replaceNumber },
  { id: 'number-word-replaced', check: 'number', caughtBy: FIGURES, sides: ['original'], edit: edits.replaceNumberWord },
  { id: 'day-changed', check: 'date', caughtBy: FIGURES, sides: ['original'], edit: edits.changeDay },
  { id: 'month-changed', check: 'date', caughtBy: FIGURES, sides: ['original'], edit: edits.changeMonth },
  { id: 'year-changed', check: 'date', caughtBy: FIGURES, sides: ['original'], edit: edits.changeYear },
  { id: 'hour-changed', check: 'time', caughtBy: FIGURES, sides: ['original'], edit: edits.changeHour },
  { id: 'minutes-changed', check: 'time', caughtBy: FIGURES, sides: ['original'], edit: edits.changeMinutes },
  { id: 'link-changed', check: 'link', caughtBy: ['link'], sides: ['other'], edit: edits.changeLink },
  { id: 'email-changed', check: 'link', caughtBy: ['link'], sides: ['other'], edit: edits.changeEmail },
  // Checks added in 0.2.0. The English side is changed, as for dates, so
  // that the planting needs no knowledge of the other language.
  { id: 'unit-changed', check: 'number', caughtBy: FIGURES, sides: ['original'], edit: edits.changeUnit, note: 'unit-differs', since: '0.2.0' },
  {
    id: 'limit-reversed', check: 'number', caughtBy: [...FIGURES, 'negation'], sides: ['original'], edit: edits.reverseLimit,
    note: 'limit-differs', since: '0.2.0', needs: 'limits',
  },
  {
    id: 'weekday-changed', check: 'date', caughtBy: FIGURES, sides: ['original'], edit: edits.changeWeekday,
    note: 'weekday-differs', since: '0.2.0', needs: 'weekdays',
  },
  { id: 'values-exchanged', check: 'number', caughtBy: FIGURES, sides: ['other'], exchange: true, note: 'places-exchanged', since: '0.2.0' },
  { id: 'negation-removed', check: 'negation', caughtBy: ['negation'], sides: ['original', 'other'], edit: edits.removeNegation },
  { id: 'negation-added', check: 'negation', caughtBy: ['negation'], sides: ['original', 'other'], edit: edits.addNegation },
  { id: 'must-to-should', check: 'obligation', caughtBy: ['obligation'], sides: ['other'], edit: edits.mustToShould, only: 'rewrite' },
  { id: 'must-to-may', check: 'obligation', caughtBy: ['obligation'], sides: ['other'], edit: edits.mustToMay, only: 'rewrite' },
  { id: 'will-to-may', check: 'obligation', caughtBy: ['obligation'], sides: ['other'], edit: edits.willToMay, only: 'rewrite' },
  { id: 'sentence-dropped', check: 'passage', caughtBy: ['passage'], sides: ['other'], passage: 'sentence-dropped' },
  { id: 'paragraph-dropped', check: 'passage', caughtBy: ['passage'], sides: ['other'], passage: 'paragraph-dropped' },
  { id: 'sentence-added', check: 'passage', caughtBy: ['passage'], sides: ['other'], passage: 'sentence-added' },
];

/** A document with one error in it. Name and corpus are those of the intact one. */
export interface Planted extends PairedDocument {
  kind: ErrorKind;
  side: Side;
  /** The changed units, or the ones that are gone, as numbered on the side that still has them. */
  units: number[];
  from: string;
  to: string;
  /**
   * The changed figure is the label of a list item, such as '(4)' or '4.' at
   * the start of an item. The engine leaves those alone on purpose.
   */
  label?: true;
}

/** The number given to a sentence that is added. No document is this long. */
export const ADDED_UNIT = 1_000_000;

const withUnits = (paragraphs: Paragraph[], change: (units: Unit[], at: number) => Unit[]): Paragraph[] =>
  paragraphs.map((paragraph, at) => ({ ...paragraph, units: change(paragraph.units, at) }));

/** Where an error of one kind can be planted. */
export interface Place {
  document: PairedDocument;
  side: Side;
  paragraph: number;
  unit: Unit;
}

export function placesFor(kind: ErrorKind, side: Side, documents: readonly PairedDocument[]): Place[] {
  return documents.flatMap((document) => {
    const paragraphs = document[side].map((paragraph, index) => ({ ...paragraph, index })).filter(({ units }) => units.length > 0);
    if (kind.passage === 'paragraph-dropped') {
      return paragraphs.map(({ index, units }) => ({ document, side, paragraph: index, unit: units[0]! }));
    }
    if (kind.exchange) {
      // The next sentence may open the next paragraph.
      const all = paragraphs.flatMap(({ index, units }) => units.map((unit) => ({ index, unit })));
      return all.slice(0, -1).map(({ index, unit }) => ({ document, side, paragraph: index, unit }));
    }
    const fit = kind.passage === 'sentence-dropped' ? paragraphs.filter(({ units }) => units.length > 1) : paragraphs;
    return fit.flatMap(({ index, units }) =>
      units
        // A sentence is added after another one, not after a title or a label.
        .filter(({ text }) => kind.passage !== 'sentence-added' || isSentence(text))
        .map((unit) => ({ document, side, paragraph: index, unit })),
    );
  });
}

/** Ends like a sentence, in any of the scripts. */
const isSentence = (text: string): boolean => /[.!?।॥۔؟。！？]["'”’»)\]]*$/u.test(text);

export interface Planter {
  lang: LangCode;
  /** Sentences in the language of the other side that may be added to a document. */
  spare: (document: PairedDocument) => readonly string[];
}

/** Sentences from the other documents. `topicOf` keeps two versions of one text apart. */
export function spareSentences<T extends PairedDocument>(documents: readonly T[], topicOf: (document: T) => string): Planter['spare'] {
  const all = documents.flatMap((document) =>
    document.other.flatMap(({ units }) => units.map(({ text }) => ({ topic: topicOf(document), text }))),
  );
  const sentences = all.filter(({ text }) => isSentence(text));
  return (document) => sentences.filter(({ topic }) => topic !== topicOf(document as T)).map(({ text }) => text);
}

/** A figure at the start of a list item: '(4)', '4.', '4)', '1.2' or '4 -'. */
// A time such as '7.30 am' at the head of a table cell is not a label.
const LIST_LABEL = /^\s*(?:\(\p{Nd}{1,3}\)|\p{Nd}{1,3}(?:\.\p{Nd}{1,3}){0,3}[.)]|\p{Nd}{1,3}(?:\.\p{Nd}{1,3}){1,3}|\p{Nd}{1,3} ?[-–ـ।۔、．）])(?=\s)(?!\s*(?:am|pm|a\.m\.|p\.m\.|h)(?!\p{L}))/iu;

/** True when the first change between the two texts lies in the label of a list item. */
export function inListLabel(before: string, after: string): boolean {
  const label = LIST_LABEL.exec(before);
  if (!label) return false;
  let at = 0;
  while (at < before.length && before[at] === after[at]) at++;
  return at < label[0].length;
}

/**
 * What the other version says beside a unit: the unit with the same number,
 * where both sides are numbered alike, and otherwise the whole other text.
 */
function partnerOf(document: PairedDocument, side: Side, unit: Unit, lang: LangCode): Partner {
  const away = side === 'original' ? 'other' : 'original';
  const units = document[away].flatMap((paragraph) => paragraph.units);
  const same = units.find(({ id }) => id === unit.id);
  return { text: same ? same.text : units.map(({ text }) => text).join(' '), lang: away === 'original' ? 'en' : lang };
}

export function plantAt(kind: ErrorKind, { document, side, paragraph, unit }: Place, { lang, spare }: Planter, random: Random): Planted | undefined {
  const changed = (paragraphs: Paragraph[], units: number[], edit: Pick<Edit, 'from' | 'to'>): Planted => ({
    ...document, [side]: paragraphs, kind, side, units, from: edit.from, to: edit.to,
  });
  const here = document[side];
  if (kind.exchange) {
    const all = here.flatMap((one) => one.units);
    const next = all[all.findIndex(({ id }) => id === unit.id) + 1];
    if (!next) return undefined;
    const [first, second] = [partnerOf(document, side, unit, lang), partnerOf(document, side, next, lang)];
    // Where the sides are numbered apart, both partners are the same whole text.
    const partners = first.text === second.text ? { first, second: first } : { first, second };
    const edit = edits.exchangeValues(unit.text, next.text, side === 'original' ? 'en' : lang, random, partners);
    if (!edit) return undefined;
    const [one, two] = edit;
    const paragraphs = withUnits(here, (units) =>
      units.map((each) => (each === unit ? { ...each, text: one.text } : each === next ? { ...each, text: two.text } : each)),
    );
    return changed(paragraphs, [unit.id, next.id], { from: `${one.from} … ${two.from}`, to: `${one.to} … ${two.to}` });
  }
  switch (kind.passage) {
    case 'sentence-dropped':
      return changed(withUnits(here, (units) => units.filter((one) => one !== unit)), [unit.id], { from: unit.text, to: '' });
    case 'paragraph-dropped': {
      const gone = here[paragraph]!.units;
      return changed(withUnits(here, (units, at) => (at === paragraph ? [] : units)), gone.map(({ id }) => id), {
        from: gone.map(({ text }) => text).join(' '), to: '',
      });
    }
    case 'sentence-added': {
      const text = random.pick(spare(document));
      const added = { id: ADDED_UNIT, text };
      return changed(withUnits(here, (units) => units.flatMap((one) => (one === unit ? [one, added] : [one]))), [ADDED_UNIT], { from: '', to: text });
    }
    default: {
      const partner = kind.since === undefined ? undefined : partnerOf(document, side, unit, lang);
      const edit = kind.edit?.(unit.text, side === 'original' ? 'en' : lang, random, partner);
      if (!edit) return undefined;
      const paragraphs = withUnits(here, (units) => units.map((one) => (one === unit ? { ...one, text: edit.text } : one)));
      const planted = changed(paragraphs, [unit.id], edit);
      return inListLabel(unit.text, edit.text) ? { ...planted, label: true } : planted;
    }
  }
}

/** Up to `most` errors of one kind on one side, each in a sentence of its own. */
export function plant(
  kind: ErrorKind,
  side: Side,
  documents: readonly PairedDocument[],
  planter: Planter,
  most: number,
  seed: string,
): Planted[] {
  const random = randomFrom(`${seed}/${kind.id}/${side}`);
  const planted: Planted[] = [];
  for (const place of random.sample(placesFor(kind, side, documents), Infinity)) {
    if (planted.length === most) break;
    const error = plantAt(kind, place, planter, random);
    if (error) planted.push(error);
  }
  return planted;
}

/** Puts an address at the end of each unit that has one in the list. */
export function addAddresses(paragraphs: Paragraph[], addresses: ReadonlyMap<number, string>): Paragraph[] {
  return withUnits(paragraphs, (units) =>
    units.map((unit) => {
      const address = addresses.get(unit.id);
      return address === undefined ? unit : { ...unit, text: edits.withAddress(unit.text, address) };
    }),
  );
}

/** The same document with addresses on both sides, one in every second paragraph. */
export function withAddresses(document: PairedDocument, seed: string): PairedDocument {
  const random = randomFrom(`addresses/${seed}/${document.name}`);
  const chosen = document.original.filter((_, index) => index % 2 === 0);
  const addresses = new Map(chosen.map(({ units }) => [units.at(-1)!.id, edits.pickAddress(random)]));
  return { ...document, original: addAddresses(document.original, addresses), other: addAddresses(document.other, addresses) };
}
