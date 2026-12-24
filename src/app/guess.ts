/** The page's guess at the language of a text. It only sets the list of languages, and no check reads it. */

import { guessLanguage } from '../engine/language.ts';
import type { LangCode } from '../engine/types.ts';

/** Words of Spanish, French and Italian that the engine's list of frequent words has under Romanian and not under them. */
const SHARED = /(?<!\p{L})(?:al|de|la|un)(?!\p{L})/giu;
const SHARED_BY: readonly (LangCode | undefined)[] = ['es', 'fr', 'it', 'ro'];

/**
 * The engine's guess, or a second one without the shared words where the first
 * is Romanian or none. With them, a short letter in Spanish can pass for
 * Romanian, or come too close to it for a guess. The engine's own lists wait
 * for the next version of the checks, because the published results carry a
 * checksum of its folder.
 */
export function likelyLanguage(text: string): LangCode | undefined {
  const guess = guessLanguage(text);
  if (guess !== undefined && guess !== 'ro') return guess;
  const again = guessLanguage(text.replace(SHARED, ' '));
  return SHARED_BY.includes(again) ? again : undefined;
}
