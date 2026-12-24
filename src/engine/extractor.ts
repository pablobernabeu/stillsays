/**
 * The workbench on which the facts of one passage are collected. Every pass
 * reads the normalised text and claims the characters that it has used.
 */
import type { Fact, FactKind, LangCode } from './types.ts';
import { anyLexiconFor, baseLanguage } from './lexicon/index.ts';
import type { CompiledLexicon, LimitSide } from './lexicon/index.ts';
import { normalise, sourceSpan } from './text.ts';
import type { MappedText } from './text.ts';
import type { Unit } from './units.ts';

/** The smallest part of a fact that can be compared with the other side. */
export interface Atom {
  type: 'figure' | 'month' | 'clock';
  /** Possible values. Months are 1 to 12 and times are minutes after midnight. */
  values: number[];
  /** The same characters read as separate numbers. */
  split: number[];
  /** The value before a word such as 'million' was applied. */
  unscaled: number[];
  /** A time of day that the figure may also stand for, in minutes. */
  clock?: number;
  /** A reference such as 'HB/7731/K' or '00123', in which every sign counts. */
  code?: string;
  /** Units that the word or sign beside the figure may stand for. Empty when none is known. */
  units: Unit[];
  /** A minus sign, or a word for it, stands before the figure. */
  minus: boolean;
  /** Written in digits, as opposed to words. */
  digits: boolean;
  /** False when it can explain the other side but must not raise a finding by itself. */
  firm: boolean;
  /** False for words with another common meaning, such as 'second' or 'May'. */
  known: boolean;
  /** A word for a half, such as 'half an hour' or Spanish 'medio'. */
  half?: true;
  /** For times: the half of the day is known. */
  exact: boolean;
}

/** A fact with its parts. `start` and `end` refer to the original text. */
export interface Mention extends Fact {
  atoms: Atom[];
  firm: boolean;
  /** The normalised text and its place there, for passes that look around. */
  plain: string;
  from: number;
  to: number;
  /** Where the unit after the figure ends in the normalised text. */
  unitEnd?: number;
  /** The figure with its unit, for showing which unit has changed. */
  measured?: Pick<Fact, 'text' | 'start' | 'end'>;
  /** The number of a clause or a step, which may change without any loss. */
  label?: true;
  /** Whether the words or the sign beside it make it an upper or a lower limit. */
  limit?: LimitSide;
  /** The limit is a sign in a right-to-left text, which shows '<' as '>', so the writer may have typed either. */
  mirrored?: true;
  /** The figure with those words or that sign: 'no more than 4', '>38'. */
  limited?: Pick<Fact, 'text' | 'start' | 'end'>;
}

export function atom(type: Atom['type'], values: number[], more: Partial<Atom> = {}): Atom {
  return { type, values, split: [], unscaled: [], units: [], minus: false, digits: true, firm: true, known: true, exact: false, ...more };
}

export class Extractor {
  readonly mapped: MappedText;
  readonly text: string;
  readonly lang: LangCode;
  /** The word lists of the language, or only its months. */
  readonly lexicon: CompiledLexicon | undefined;
  /** True where the month comes before the day, as in '04/06/2027' for 6 April. */
  readonly monthFirst: boolean;
  mentions: Mention[] = [];
  readonly #claimed: Uint8Array;

  constructor(source: string, lang: LangCode, monthFirst: boolean) {
    this.lang = baseLanguage(lang);
    this.monthFirst = monthFirst;
    this.mapped = normalise(source, this.lang);
    this.text = this.mapped.text;
    this.lexicon = anyLexiconFor(this.lang);
    this.#claimed = new Uint8Array(this.text.length);
  }

  free(start: number, end: number): boolean {
    for (let i = start; i < end; i += 1) if (this.#claimed[i] === 1) return false;
    return true;
  }

  claim(start: number, end: number): void {
    this.#claimed.fill(1, start, end);
  }

  fact(kind: FactKind, start: number, end: number, value: string): Fact {
    return { kind, ...this.quote(start, end), value };
  }

  /** Adds a fact without claiming its characters, for words that may turn out to be something else. */
  note(kind: FactKind, start: number, end: number, value: string, atoms: Atom[]): Mention {
    const mention: Mention = {
      ...this.fact(kind, start, end, value), atoms, firm: atoms.length === 0 || atoms.some((part) => part.firm),
      plain: this.text.slice(start, end), from: start, to: end,
    };
    this.mentions.push(mention);
    return mention;
  }

  add(kind: FactKind, start: number, end: number, value: string, atoms: Atom[]): Mention {
    this.claim(start, end);
    return this.note(kind, start, end, value, atoms);
  }

  /** A stretch of the text as the reader sees it. */
  quote(from: number, to: number): Pick<Fact, 'text' | 'start' | 'end'> {
    const span = sourceSpan(this.mapped, from, to);
    return { text: this.mapped.source.slice(span.start, span.end), ...span };
  }

  /** Notes that a unit follows a mention and ends at this position. */
  measure(mention: Mention, end: number): void {
    mention.measured = this.quote(mention.from, end);
    mention.unitEnd = end;
  }

  /** Gives a mention another place, and drops those that the new place covers. */
  widen(mention: Mention, start: number, end: number): void {
    Object.assign(mention, this.quote(start, end), { from: start, to: end, plain: this.text.slice(start, end) });
    this.mentions = this.mentions.filter((other) => other === mention || other.to <= start || other.from >= end);
    this.claim(start, end);
  }

  /** The text just before and just after a position, for patterns that look around. */
  before(at: number, length = 24): string {
    return this.text.slice(Math.max(0, at - length), at);
  }

  after(at: number, length = 32): string {
    return this.text.slice(at, at + length);
  }
}
