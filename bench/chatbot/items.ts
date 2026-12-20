/** The shapes of the files in this folder, and the rule that says what counts as a catch. */

import { resolve } from 'node:path';
import type { LangCode, Mode } from '../../src/engine/types.ts';
import { root } from '../../scripts/models.ts';

export const folder = resolve(root, 'bench/chatbot');

/** What whoever collects the answers shows to the chatbot. */
export interface Task {
  id: string;
  mode: Mode;
  /** Language of the second text. The first is always in English. */
  lang: LangCode;
  original: string;
  other: string;
}

export interface TaskFile {
  about: string;
  /** The same request for every pair. `{language}` stands for the name of the language. */
  questions: Record<Mode, string>;
  answerFormat: string;
  /** Where the answers go, so that score.ts finds them. */
  saveAs: string;
  tasks: Task[];
}

export interface PlantedError {
  error: string;
  /** The text in which the change was made. */
  side: 'original' | 'other';
  from: string;
  to: string;
  /** The sentences that no longer agree, as they stand in the task. Empty where one is missing. */
  sentences: { original: string; other: string };
}

export interface KeyFile {
  about: string;
  key: { id: string; source: string; planted: PlantedError | null }[];
}

/** One place that a chatbot or the engine points to, quoted from the two texts. */
export interface Difference {
  original?: string;
  other?: string;
  reason?: string;
}

export interface AnswerFile {
  /** Name and version of what gave the answers, with its settings. */
  by: string;
  date: string;
  settings?: string;
  /**
   * Whether the pairs were new to the system when it answered. The answers of
   * StillSays 0.1.0 were blind; version 0.2.0 was written after they had been
   * scored, so its answers are a second use of the same pairs.
   */
  use?: string;
  answers: { id: string; differences: Difference[] }[];
}

/** Letters and figures only, since quotes lose marks and spaces on the way. */
const bare = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** Words of the quote that also stand in the sentence, as a share. */
function shared(quote: string, sentence: string): number {
  const words = quote.split(' ');
  const known = new Set(sentence.split(' '));
  return words.filter((word) => known.has(word)).length / words.length;
}

const LONG_QUOTE = 5;

function quotes(quote: string | undefined, sentence: string, text: string): boolean {
  const [q, s] = [bare(quote ?? ''), bare(sentence)];
  if (q === '' || s === '') return false;
  if (q.includes(s)) return true;
  // A figure alone may stand in several sentences, so it has to belong to this one only.
  if (s.includes(q)) return q.split(' ').length >= LONG_QUOTE || bare(text).split(q).length === 2;
  return q.split(' ').length >= LONG_QUOTE && shared(q, s) >= 0.7;
}

/** True when a place pointed to is the sentence with the planted error, on either side. */
export function pointsTo({ original, other }: Difference, { sentences }: PlantedError, task: Task): boolean {
  return quotes(original, sentences.original, task.original) || quotes(other, sentences.other, task.other);
}
