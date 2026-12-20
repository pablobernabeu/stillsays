import type { LangCode } from '../types.ts';
import type { Unit } from '../units.ts';

/**
 * Words that carry facts in one language. Lists are strings divided by '|'.
 * A space stands for spaces or a hyphen, '*' for any further letters, '_' for
 * one word and '~' for a few words.
 */
export interface Lexicon {
  lang: LangCode;
  /** The mark between whole units and decimals in formal writing, where it is known. */
  decimal?: '.' | ',';
  /** Pattern of small words written joined to the next one, as in Arabic. */
  joinedPrefix?: string;
  /** Cardinals with no other common meaning. They can raise a finding. */
  numbers?: Record<number, string>;
  /**
   * Ordinals, fractions, multiples and cardinals with a second meaning. They
   * can explain a figure on the other side but never raise a finding. Halves
   * and quarters stand under the percentage that they replace. A word may stand
   * under several values.
   */
  looseNumbers?: Record<number, string>;
  /**
   * The smallest number word that can raise a finding. Above 3 where small
   * numbers are often absorbed by a dual or a word for 'both'.
   */
  smallestRaised?: number;
  /** Words for a group of so many, which may multiply the number before them: 'two dozen'. */
  groups?: Record<number, string>;
  /** Words that may join the parts of one number, as in 'two hundred and six'. */
  numberJoiner?: string;
  /** Multipliers that follow a figure or a number word. */
  scales?: Record<number, string>;
  /** Short forms of the multipliers, read only directly after a figure. */
  scaleSymbols?: Record<number, string>;
  /** January to December. */
  months?: string[];
  /** Months whose name is also an everyday word (1 to 12). */
  ambiguousMonths?: number[];
  /** Small words that may stand between the day, the month and the year. */
  dateJoiner?: string;
  /** Monday to Sunday. */
  weekdays?: string[];
  /**
   * Short forms, and names with another common meaning, such as Romanian
   * 'luni', which is also 'months'. They count only beside a date, a time or a
   * name from the first list.
   */
  looseWeekdays?: string[];
  percent?: string;
  currencies?: string;
  /** Words for units after a figure. A word may stand under several units. */
  units?: Partial<Record<Unit, string>>;
  limits?: LimitWords;
  /** Words for a minus sign before a figure. */
  minus?: string;
  /** Phrases that make a temperature negative from anywhere in the passage. */
  belowZero?: string;
  /** Halves and quarters of an hour or of another unit. */
  halves?: Half[];
  dayParts?: DayParts;
  negation?: NegationWords;
  /** Abbreviations that do not end a sentence, without their last full stop. */
  abbreviations?: string;
}

/**
 * Phrases that make a figure an upper or a lower limit. The longest phrase
 * beside the figure decides, so that 'no more than' wins over 'more than'.
 */
export interface LimitWords {
  /** Upper and lower limits that stand before any figure. */
  most?: string;
  least?: string;
  /** The same after the figure, or after the noun that follows it. */
  mostAfter?: string;
  leastAfter?: string;
  /** Limits only beside a date or a time, where 'by' and 'from' set a limit. */
  until?: string;
  since?: string;
  untilAfter?: string;
  sinceAfter?: string;
}

/** 'Half past two', 'las dos y media' and 'an hour and a half'. */
export interface Half {
  before?: string;
  after?: string;
  /** What the phrase adds to the number beside it. */
  adds: number;
  /** True when the phrase is used for times of day only. */
  clock?: boolean;
}

/** Words for the half of the day, read beside a time. */
export interface DayParts {
  /** Where they stand. */
  place: 'before' | 'after';
  morning: string;
  afternoon: string;
  /** The small hours or the late evening, whichever the hour fits. */
  night?: string;
  /** 'Hour' or 'o'clock', which lets a bare figure count as a time when the words stand before it. */
  clock?: string;
}

export interface NegationWords {
  /** Words that deny on their own. Each counts as one negation. */
  strong: string;
  /**
   * Words for 'without'. They are counted beside the other negations, since
   * 'nobody without a ticket' denies twice.
   */
  without?: string;
  /**
   * Words that only agree with another negation, such as Spanish 'nadie'
   * after 'no'. They count when no strong word is present.
   */
  concord?: string;
  /** Set phrases whose negative word denies nothing, such as 'not only'. */
  idioms?: string;
  /**
   * Phrases that deny a limit and nothing else, such as 'not just'. Another
   * language may say 'also', but between two English texts they should survive.
   */
  limits?: string;
  /** The same as idioms for phrases that close a clause, such as 'or not'. */
  closing?: string;
  /**
   * Words that are themselves negative, such as 'unable' and 'unless'. Other
   * languages write many of them with a plain negation, so a negation on one
   * side and such a word on the other agree.
   */
  alike?: string;
  /**
   * Words for what can also be put as the denial of its opposite, such as
   * 'unsafe', 'exempt', 'prohibited' and 'otherwise'. They explain a negation
   * on the other side in the same way, and nothing is said when they go.
   */
  opposites?: string;
  /** Phrases that only look like a word of these lists, such as Spanish 'hace falta' ('it is necessary'). */
  neutral?: string;
  /**
   * Words that a translator may use in place of a negation, such as 'unable'.
   * They make a difference between the two sides less telling.
   */
  soft?: string;
}

export type ObligationValue = 'must' | 'should' | 'may' | 'can' | 'will' | 'need not';

/**
 * What a modal phrase asks of the reader. 'Must not', 'cannot' and 'is
 * prohibited' all forbid, while 'may not' forbids or only doubts.
 */
export type Duty = 'must' | 'should' | 'may' | 'can' | 'will' | 'need not' | 'must not' | 'should not' | 'may not' | 'will not';

/** English only. */
export interface ModalWords {
  /** Every phrase with its meaning. The longest phrase wins. */
  duties: Record<Duty, string>;
  /** Verbs that open an instruction, such as 'send' and 'keep'. */
  instructions: string;
  /** Keys are the comparable form. */
  conditions: Record<string, string>;
}
