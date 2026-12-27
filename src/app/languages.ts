/** Which languages the page lists, and what it can check in each of them. */

import type { CheckId, Evidence, Finding, LangCode, Mode } from '../engine/types.ts';
import { likelyLanguage } from './guess.ts';

/** Stands for a language that is not in the list. Figures and links need no word list. */
export const OTHER_LANGUAGE = 'und';

type WordCheck = 'date' | 'negation';

/**
 * What the word lists of the engine cover: month names, negatives or both.
 * The lists themselves are large and stay in the worker, so this is a copy of
 * `lexiconLanguages()` in brief. A test keeps the two in step.
 */
export const WORD_LISTS: Readonly<Record<LangCode, readonly WordCheck[]>> = {
  ar: ['date', 'negation'],
  bn: ['date', 'negation'],
  es: ['date', 'negation'],
  fr: ['date', 'negation'],
  hi: ['date', 'negation'],
  it: ['date', 'negation'],
  pa: ['date'],
  pl: ['date', 'negation'],
  pt: ['date', 'negation'],
  ro: ['date', 'negation'],
  so: ['date'],
  tr: ['date'],
  uk: ['date', 'negation'],
  ur: ['date', 'negation'],
};

/** Lists of months without days of the week, units or words such as 'at least'. In step with the engine as well. */
const MONTHS_ONLY: readonly LangCode[] = ['pa', 'so'];

/** Whether the checks know the days of the week and the words that make a figure a limit. */
export const readsLimits = (lang: LangCode): boolean => lang === 'en' || (WORD_LISTS[lang] !== undefined && !MONTHS_ONLY.includes(lang));

/** Whether the checks know words such as 'thousand', which make a figure larger. */
export const readsMultipliers = (lang: LangCode): boolean => lang === 'en' || WORD_LISTS[lang] !== undefined;

/** Languages with a model into English, in step with `models.lock.json` in the same way. */
export const WITH_MODEL: readonly LangCode[] = [
  'ar', 'bg', 'bn', 'cs', 'de', 'el', 'es', 'fa', 'fr', 'gu', 'hi', 'hu', 'it',
  'lt', 'nl', 'pl', 'pt', 'ro', 'ru', 'sq', 'ta', 'tr', 'uk', 'ur', 'vi', 'zh',
];

/** Asked for often in the United Kingdom, and without a small model or a tested word list. */
const FIGURES_ONLY: readonly LangCode[] = ['ckb', 'ps', 'ti'];

/**
 * Choices for which the engine has no guess. It can take a text in Czech for
 * Polish, or one in a language that is not listed for a neighbour of it, so
 * the page does not question these choices.
 */
const NEVER_GUESSED: readonly LangCode[] = ['cs', OTHER_LANGUAGE];

/**
 * Guesses that say little about a short text, with the languages that such a
 * text may be in instead. The engine takes Cyrillic without the 'ы' of Russian
 * or the 'і' of Ukrainian for Bulgarian, but a short text in Russian or
 * Ukrainian may have neither. It also counts a few letters for one language
 * that others share: the 'ê' of Portuguese and the 'ù' of Italian for French,
 * the 'ą' of Lithuanian for Polish and the 'ş' of Turkish for Romanian.
 */
const UNSURE_WHEN_SHORT: Readonly<Record<LangCode, readonly LangCode[]>> = {
  bg: ['ru', 'uk'],
  ar: ['fa', 'ur', 'ps', 'ckb'],
  fa: ['ur', 'ps', 'ckb'],
  am: ['ti'],
  fr: ['it', 'pt'],
  pl: ['lt'],
  ro: ['tr'],
};

/** In letters, because a long timetable or price list may hold few words. About 300 characters of prose have as many. */
const SHORT = 220;

const LETTER = /\p{L}/gu;
const LATIN = /\p{Script=Latin}+/gu;
/** Names of two words or more, such as 'Department of Cardiology'. */
const NAMES = /(?<![\p{L}’'-])\p{Lu}[\p{L}’'-]*(?:\s+(?:of|the|for|and|\p{Lu}[\p{L}’'-]*))+/gu;

const contradicts = (chosen: LangCode, guess: LangCode, text: string): boolean =>
  guess !== chosen && !(UNSURE_WHEN_SHORT[guess]?.includes(chosen) && (text.match(LETTER)?.length ?? 0) < SHORT);

/** Whether the guess at a text is firm enough to question the language that the user chose for it. */
export function mayQuestion(chosen: LangCode, guess: LangCode, text: string): boolean {
  if (NEVER_GUESSED.includes(chosen) || !contradicts(chosen, guess, text)) return false;
  // One word of Pashto or a Ukrainian name can decide the guess at a whole letter in Arabic or Russian, but not at both halves of it.
  const middle = text.indexOf(' ', text.length / 2);
  if (middle > 0 && [text.slice(0, middle), text.slice(middle)].some((half) => likelyLanguage(half) === chosen)) return false;
  // Translated letters keep the English names of clinics, and one in Chinese can then have more Latin letters than others.
  const agreesWithout = (names: RegExp, ifUnsure: boolean): boolean => {
    const rest = text.replace(names, ' ');
    const again = likelyLanguage(rest);
    // A text all in capitals is not a name, and nothing is left of it here.
    return again === undefined ? ifUnsure && /\p{L}/u.test(rest) : !contradicts(chosen, again, rest);
  };
  return !agreesWithout(LATIN, false) && !(guess === 'en' && agreesWithout(NAMES, true));
}

/**
 * The models in this build, set by scripts/build.ts. A page that offered a
 * model that its site does not have would send people to try again for ever.
 */
declare const SITE_MODELS: string | undefined;
const onSite = new Set(typeof SITE_MODELS === 'string' ? SITE_MODELS.split(' ') : WITH_MODEL);

export const hasModel = (lang: LangCode): boolean => WITH_MODEL.includes(lang) && onSite.has(lang);

export interface LanguageSupport {
  lang: LangCode;
  /** Checks that run as soon as the texts are compared. */
  now: CheckId[];
  /** Checks that run or improve after the translation into English. */
  afterTranslation: CheckId[];
  /** Whether results of the tests are published. Undefined while the results are not there. */
  tested: boolean | undefined;
}

export type SupportLevel = 'words' | 'translation' | 'figures' | 'untested';

function isOff(evidence: Evidence | undefined, lang: LangCode, check: CheckId, basis: Finding['basis']): boolean {
  const status = evidence?.languages.find((entry) => entry.lang === lang);
  return status?.display[check]?.[basis] === 'off';
}

export const isTested = (evidence: Evidence | undefined, lang: LangCode): boolean | undefined =>
  evidence?.languages.some((entry) => entry.lang === lang);

export function supportFor(lang: LangCode, evidence?: Evidence): LanguageSupport {
  const words = WORD_LISTS[lang] ?? [];
  const now: CheckId[] = ['number', ...(words.includes('date') ? (['date'] as const) : []), 'time', 'link'];
  if (words.includes('negation')) now.push('negation');
  const later: CheckId[] = hasModel(lang) ? ['negation', 'passage'] : [];
  return {
    lang,
    now: now.filter((check) => !isOff(evidence, lang, check, 'rules')),
    afterTranslation: later.filter((check) => !isOff(evidence, lang, check, 'back-translation')),
    tested: isTested(evidence, lang),
  };
}

export function supportLevel({ now, afterTranslation, tested }: LanguageSupport): SupportLevel {
  if (tested === false) return 'untested';
  if (now.includes('negation')) return 'words';
  return afterTranslation.includes('negation') ? 'translation' : 'figures';
}

/** Every language that a version may be in, apart from English. */
export function listedLanguages(evidence?: Evidence): LanguageSupport[] {
  const codes = new Set([
    ...Object.keys(WORD_LISTS),
    ...WITH_MODEL,
    ...FIGURES_ONLY,
    ...(evidence?.languages.map(({ lang }) => lang) ?? []),
  ]);
  codes.delete('en');
  return [...codes].map((lang) => supportFor(lang, evidence));
}

export type LanguageProblem =
  /** Nobody has said what language this side is in. */
  | { kind: 'unknown'; side: 'original' | 'other' }
  /** Both sides are in English, so this is a rewrite. */
  | { kind: 'both-english' }
  /** The rewrite checks read English only. */
  | { kind: 'not-english'; side: 'original' | 'other'; lang: LangCode };

/** A reason not to compare yet, or undefined when the languages suit the mode. */
export function languageProblem(
  mode: Mode,
  langs: { original: LangCode | undefined; other: LangCode | undefined },
): LanguageProblem | undefined {
  for (const side of ['original', 'other'] as const) {
    const lang = langs[side];
    if (mode === 'rewrite' && lang !== undefined && lang !== 'en') return { kind: 'not-english', side, lang };
    if (mode === 'translation' && lang === undefined) return { kind: 'unknown', side };
  }
  return mode === 'translation' && langs.original === 'en' && langs.other === 'en' ? { kind: 'both-english' } : undefined;
}
