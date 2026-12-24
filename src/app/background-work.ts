/** What the worker does, apart from the messages, so that tests can call it directly. */

import { compare, segment } from '../engine/index.ts';
import type { DocumentInput, LangCode } from '../engine/types.ts';
import { ReadError, readFile, readText } from '../readers/index.ts';
import type { Compared, CompareTask, FileRead, ReadTask, Source, Trouble } from './background-protocol.ts';
import { likelyLanguage } from './guess.ts';
import { agreeingFacts } from './threads.ts';

/** Old text files are decoded with this until their letters show the language. */
const FIRST_GUESS: LangCode = 'en';

/** More than a book, and still little enough to show. A small crafted file can hold far more. */
const MOST_CHARACTERS = 2_000_000;
const MOST_PARAGRAPHS = 50_000;

/** The comparison takes time and memory with the square of the length: about four seconds at this size. */
export const MOST_SENTENCES = 3000;

class WorkError extends Error {
  readonly trouble: Trouble;

  constructor(trouble: Trouble) {
    super(trouble.kind);
    this.trouble = trouble;
  }
}

export function troubleFrom(error: unknown): Trouble {
  if (error instanceof WorkError) return error.trouble;
  if (error instanceof ReadError) return { kind: 'unreadable', code: error.code, found: error.found };
  // The names that a browser uses when another program holds a file, or when it has gone.
  if (error instanceof DOMException && /^Not(?:Readable|Found)Error$/.test(error.name)) return { kind: 'locked' };
  return { kind: 'fault', detail: String(error) };
}

function refuseTooMuch({ blocks }: DocumentInput): void {
  const characters = blocks.reduce((sum, { text }) => sum + text.length, 0);
  if (characters > MOST_CHARACTERS || blocks.length > MOST_PARAGRAPHS) throw new WorkError({ kind: 'too-much-text' });
}

export async function read({ file, lang }: Omit<ReadTask, 'type'>): Promise<FileRead> {
  const input = await readFile(file, lang ?? FIRST_GUESS);
  refuseTooMuch(input);
  if (lang !== undefined) return { input, guess: undefined };
  const guess = likelyLanguage(input.blocks.map(({ text }) => text).join('\n'));
  if (guess === undefined || guess === FIRST_GUESS) return { input, guess };
  // Only old text files are read differently in another language.
  const isWord = /\.docx$/i.test(file.name);
  return { input: isWord ? { ...input, lang: guess } : await readFile(file, guess), guess };
}

function documentOf(source: Source, side: 'original' | 'other'): DocumentInput {
  if ('input' in source) return source.input;
  if (source.text.length > MOST_CHARACTERS) throw new WorkError({ kind: 'too-much-text', side });
  try {
    return readText(source.text, source.lang);
  } catch (error) {
    throw error instanceof ReadError ? new WorkError({ kind: 'no-words', side }) : error;
  }
}

export function compareSources({ original, other, options }: Omit<CompareTask, 'type'>): Compared {
  const [left, right] = [documentOf(original, 'original'), documentOf(other, 'other')];
  const sentences = Math.max(segment(left).length, segment(right).length);
  if (sentences > MOST_SENTENCES) throw new WorkError({ kind: 'too-long', sentences, limit: MOST_SENTENCES });
  const comparison = compare(left, right, options);
  return { comparison, links: agreeingFacts(comparison, { original: left.lang, other: right.lang }) };
}
