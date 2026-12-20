export { compare } from './compare.ts';
export { segment } from './segment.ts';
export { extractFacts } from './facts.ts';
export { guessLanguage } from './language.ts';
export { textDirection } from './text.ts';
export { lexiconLanguages } from './lexicon/index.ts';
export type { LexiconSupport } from './lexicon/index.ts';
export type * from './types.ts';

/** Raised whenever a rule or a word list changes, since the evidence depends on both. */
export const ENGINE_VERSION = '0.2.0';
