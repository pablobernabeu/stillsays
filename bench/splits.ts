/**
 * Which text served which purpose. Rows are counted from 1, as in the
 * published files.
 *
 * Development: the word lists and rules were written and tuned on it.
 *
 * Seen: it was held out while the rules were tuned, but two evaluations were
 * run on it and one rule was changed between them. Its figures are not
 * published as the result of the test.
 *
 * Final: nobody had read it or run the checks on it when the rules were
 * frozen. The published figures come from this part only.
 *
 * FLORES-200 was added to the evaluation because the other two corpora had
 * almost nothing left. Every row of TICO-19 had been used in the eight
 * languages that the word lists were tuned on, and only 100 rows of NTREX-128
 * were spare. FLORES-200 is untouched in all languages, English included.
 *
 * Confirmation: WMT24++, added after the final split had been read twice, for
 * the first and the second version of the rules. No rule was written or
 * changed with it in view, and no other split reads it.
 */

import type { Row } from './corpora.ts';

export type Split = 'development' | 'seen' | 'final' | 'confirmation';

export const SPLITS: Split[] = ['development', 'seen', 'final', 'confirmation'];

/** The languages of WMT24++ in the evaluation, with the variety that stands for each. */
export const CONFIRMATION_VARIETIES = { es: 'es_MX', fr: 'fr_FR', pl: 'pl_PL', ar: 'ar_SA', hi: 'hi_IN', ur: 'ur_PK' } as const;
export const CONFIRMATION_LANGUAGES: string[] = Object.keys(CONFIRMATION_VARIETIES);

/** Last row of each part of NTREX-128. The order is development, final, seen. */
const NTREX_DEVELOPMENT_END = 900;
const NTREX_FINAL_END = 1000;

/**
 * An early trial of a digit rule printed its false flags over the whole of
 * NTREX-128. These two rows of the final part were among them.
 */
const NTREX_PRINTED = new Set([979, 982]);

export function splitOf({ corpus, part, number }: Pick<Row, 'corpus' | 'part' | 'number'>): Split | undefined {
  switch (corpus) {
    case 'FLORES-200':
      return 'final';
    case 'NTREX-128':
      if (number <= NTREX_DEVELOPMENT_END) return 'development';
      if (number > NTREX_FINAL_END) return 'seen';
      return NTREX_PRINTED.has(number) ? undefined : 'final';
    case 'TICO-19':
      // In the languages without word lists the translations are new to the
      // rules, but their English side is not, so the rows still count as seen.
      return part === 'dev' ? 'development' : 'seen';
    case 'WMT24++':
      return 'confirmation';
  }
}

/** The split that each GOV.UK passage carries in data/govuk-passages.json. */
export function passageSplit(label: string): Split {
  return label === 'test' ? 'final' : 'development';
}
