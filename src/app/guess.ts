/** The page's guess at the language of a text. It sets the list of languages and questions a choice, and no check reads it. */

import { guessLanguage } from '../engine/language.ts';
import type { LangCode } from '../engine/types.ts';

/** As much as the engine reads. */
const SAMPLE = 20_000;

/**
 * Words that the engine's list of frequent words has under one language only,
 * though others share them: 'no' under Portuguese, and the rest under Romanian.
 */
const SHARED = /(?<!\p{L})(?:al|de|la|no|un)(?!\p{L})/giu;
const SHARED_BY: readonly LangCode[] = ['es', 'fr', 'it', 'pt', 'ro'];

/** Letters and words of Portuguese that Spanish does not have. */
const PORTUGUESE = /[ãõâêôàç]|(?<!\p{L})(?:uma?|em|do|das|nas?|ao|às|é|os|ou|tem|seu|sua|pelo|pela|você)(?!\p{L})/iu;

/** Letters of Romanian that Spanish, French, Italian and Turkish do not have. */
const ONLY_ROMANIAN = /[ățţș]/iu;

/** Everyday words of Hindi. The engine takes its 'होते' for Marathi and its 'छ' for Nepali, wherever they stand. */
const HINDI = /(?:^|\s)(?:है|हैं|में|और)(?=\s|$|[।,.])/u;
const MARATHI_OR_NEPALI = /(?:^|\s)(?:आहे|आणि|नाही|छन्|गर्न|तपाईं)(?=\s|$|[।,.])/u;

/**
 * Persian is often typed with the Arabic forms of 'ی' and 'ک', and old text
 * files have no other 'ی'. The engine counts those forms for Arabic. Arabic has
 * none of the letters counted here, apart from a few foreign names, and it has
 * many words that end in 'ة'.
 */
function isPersian(text: string): boolean {
  const count = (pattern: RegExp): number => text.match(pattern)?.length ?? 0;
  const persian = count(/[پچژگ]/gu);
  return persian >= 3 && persian > count(/ة/gu);
}

/**
 * The engine's guess, mended where its lists mislead it. A short letter in
 * Spanish, French or Italian can pass for Romanian, one in Spanish with several
 * 'no' for Portuguese, and either can come too close to them for a guess. In
 * these cases, it guesses again without the shared words. The engine's own
 * lists wait for the next version of the checks, because the published results
 * carry a checksum of its folder.
 */
export function likelyLanguage(text: string): LangCode | undefined {
  // Some programs write a letter and its accents one by one, which the engine takes for the ends of words.
  const sample = text.slice(0, SAMPLE).normalize('NFC');
  const guess = guessLanguage(sample);
  if (guess === 'ar') return isPersian(sample) ? 'fa' : guess;
  if (guess === 'mr' || guess === 'ne') return HINDI.test(sample) && !MARATHI_OR_NEPALI.test(sample) ? 'hi' : guess;
  const isDoubtful = guess === undefined || guess === 'ro' || (guess === 'pt' && !PORTUGUESE.test(sample));
  if (!isDoubtful) return guess;
  const again = guessLanguage(sample.replace(SHARED, ' '));
  // Without its 'no', a text in Portuguese can pass for Spanish.
  if (again === 'es' && PORTUGUESE.test(sample)) return undefined;
  if (again !== undefined && SHARED_BY.includes(again)) return again;
  return guess === 'ro' && ONLY_ROMANIAN.test(sample) ? guess : undefined;
}
