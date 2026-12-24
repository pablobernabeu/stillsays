/**
 * Finds the facts in one passage: figures, dates, times, links, negations and,
 * in English, obligation words and conditions.
 *
 * Extraction runs in passes from the most specific writing to the least. Each
 * pass claims the characters that it has read, so '5.30pm' is a time and not
 * also the number 5.3.
 */
import type { Fact, LangCode } from './types.ts';
import { Extractor } from './extractor.ts';
import type { Mention } from './extractor.ts';
import { readLinks, readPhones, readReferences } from './read-addresses.ts';
import { readMonths, readNumericDates, readWeekdays } from './read-dates.ts';
import type { Weekday } from './read-dates.ts';
import { readFigures, readNumberWords, readRomanNumerals } from './read-figures.ts';
import { readDayParts, readHalves, readMinutes, readTimes } from './read-times.ts';
import { countInstructions, readConditions, readDuties, readLimits, readPolarity } from './read-words.ts';
import type { DutyFact, Instructions, Polarity } from './read-words.ts';

export type { Atom, Mention } from './extractor.ts';
export type { Weekday } from './read-dates.ts';
export type { DutyFact, Polarity } from './read-words.ts';

/** Everything that the comparison needs to know about one passage. It is shared, so nothing may change it. */
export interface Reading {
  mentions: readonly Mention[];
  weekdays: readonly Weekday[];
  polarity?: Polarity;
  duties: readonly DutyFact[];
  instructions: Instructions;
  /** True when a phrase such as 'below zero' may stand for a minus sign. */
  belowZero: boolean;
  /** False when no word begins like one for a half. Undefined when the language has no list of them. */
  mayHoldHalf?: boolean;
  /** True when the language has a list of multipliers such as 'million'. */
  scalesKnown: boolean;
}

function extract(text: string, lang: LangCode, monthFirst: boolean): Extractor {
  const x = new Extractor(text, lang, monthFirst);
  readLinks(x);
  readNumericDates(x);
  readPhones(x);
  readTimes(x);
  readMonths(x);
  readReferences(x);
  readFigures(x);
  readNumberWords(x);
  readRomanNumerals(x);
  readHalves(x);
  readMinutes(x);
  readDayParts(x);
  return x;
}

function read(text: string, lang: LangCode, monthFirst: boolean): Reading {
  const x = extract(text, lang, monthFirst);
  const limited = readLimits(x);
  const polarity = readPolarity(x, limited);
  return {
    mentions: x.mentions.sort((a, b) => a.start - b.start),
    weekdays: readWeekdays(x),
    ...(polarity ? { polarity } : {}),
    duties: readDuties(x),
    instructions: countInstructions(x),
    belowZero: x.lexicon?.belowZero?.test(x.text) === true,
    ...(x.lexicon?.half ? { mayHoldHalf: x.lexicon.half.test(x.text) } : {}),
    scalesKnown: x.lexicon?.scaleAfter !== undefined,
  };
}

/**
 * Passages that are remembered. Somebody who edits one sentence, or a test
 * that plants one error at a time, then pays for that sentence alone. When
 * the newer half is full, the older half is forgotten.
 */
const HALF_OF_MEMORY = 4000;

let newer = new Map<string, Reading>();
let older = new Map<string, Reading>();

/** `monthFirst` says that the document writes 6 April as '04/06'. */
export function readText(text: string, lang: LangCode, monthFirst = false): Reading {
  const key = `${lang} ${monthFirst ? 'm' : 'd'} ${text}`;
  const known = newer.get(key);
  if (known) return known;
  const reading = older.get(key) ?? read(text, lang, monthFirst);
  if (newer.size >= HALF_OF_MEMORY) [older, newer] = [newer, new Map()];
  newer.set(key, reading);
  return reading;
}

/**
 * All facts of one text in reading order. Figures, dates and links work in
 * every language. The rest needs a word list for the language, and obligation
 * words and conditions are read in English only. A phrase such as "can't"
 * appears twice, as a negation and as an obligation word.
 */
export function extractFacts(text: string, lang: LangCode): Fact[] {
  const x = extract(text, lang, false);
  const facts: Fact[] = x.mentions
    .filter((mention) => mention.firm || mention.atoms.some((part) => part.digits && part.type === 'figure'))
    .map(({ kind, text: written, start, end, value }) => ({ kind, text: written, start, end, value }));
  const negations = readPolarity(x, [])?.words ?? [];
  // 'Cannot' is listed as 'can' with a 'not' in the same place. 'Unable to' and
  // 'prohibited' have none, so 'can' alone would say the opposite of the text.
  const duties = readDuties(x).filter(({ duty, fact }) =>
    !duty.endsWith(' not') || negations.some((negation) => negation.start < fact.end && fact.start < negation.end));
  facts.push(...negations, ...duties.map(({ fact }) => fact), ...readConditions(x));
  return facts.sort((a, b) => a.start - b.start || b.end - a.end);
}
