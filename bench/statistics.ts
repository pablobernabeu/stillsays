/** Intervals and the release rule of docs/DESIGN.md. */

import type { Display } from '../src/engine/types.ts';

/** Most false flags in the length of a two-page letter, fixed before the final test. */
export const RELEASE_RULE = { main: 1, hint: 3, sentences: 40 };

/** Planted errors below which a figure has to be labelled as a small test. */
export const ENOUGH_PLANTED = 100;

const Z = 1.959964;

/** The 95% Wilson interval of a share, from 0 to 1. */
export function wilson(hits: number, cases: number): [low: number, high: number] {
  if (cases === 0) return [0, 1];
  const share = hits / cases;
  const spread = (Z * Z) / cases;
  const middle = share + spread / 2;
  const half = Z * Math.sqrt((share * (1 - share)) / cases + spread / (4 * cases));
  return [Math.max(0, (middle - half) / (1 + spread)), Math.min(1, (middle + half) / (1 + spread))];
}

/** False flags in the length of a two-page letter. */
export const perLetter = (flags: number, sentences: number): number =>
  sentences === 0 ? Infinity : (flags * RELEASE_RULE.sentences) / sentences;

/** Where the strong findings of a check may stand. */
export function displayOfStrong(flags: number, sentences: number): Display {
  const rate = perLetter(flags, sentences);
  return rate <= RELEASE_RULE.main ? 'main' : rate <= RELEASE_RULE.hint ? 'hint' : 'off';
}

/** Weak findings are hints at best, however rare they are. */
export function displayOfWeak(flags: number, sentences: number): Display {
  return perLetter(flags, sentences) <= RELEASE_RULE.hint ? 'hint' : 'off';
}
