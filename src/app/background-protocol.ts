/** Messages between the page and the worker that reads files and compares texts. */

import type { CompareOptions, Comparison, DocumentInput, LangCode } from '../engine/types.ts';
import type { FoundFormat, ReadErrorCode } from '../readers/errors.ts';
import type { FactLink } from './threads.ts';

/** A text as the page holds it: already read from a file, or still as it was typed. */
export type Source = { input: DocumentInput } | { text: string; lang: LangCode };

export interface CompareTask {
  type: 'compare';
  original: Source;
  other: Source;
  options: CompareOptions;
}

export interface ReadTask {
  type: 'read';
  file: File;
  /** The language that the user chose. Without one the file is read in the language that is guessed. */
  lang?: LangCode | undefined;
}

export interface Compared {
  comparison: Comparison;
  links: Map<number, FactLink[]>;
}

export interface FileRead {
  input: DocumentInput;
  /** Undefined when the text shows no language clearly. */
  guess: LangCode | undefined;
}

export interface Answers {
  compare: Compared;
  read: FileRead;
}

/** Why the worker could not do what it was asked. */
export type Trouble =
  /** The reader refused the file. */
  | { kind: 'unreadable'; code: ReadErrorCode; found?: FoundFormat | undefined }
  /** The browser could not open the file. */
  | { kind: 'locked' }
  /** A small file can unpack to far more text than a page can show. `side` is for typed text. */
  | { kind: 'too-much-text'; side?: 'original' | 'other' }
  /** Typed text of marks only, such as a row of dashes. */
  | { kind: 'no-words'; side: 'original' | 'other' }
  | { kind: 'too-long'; sentences: number; limit: number }
  /** A fault of the page itself. */
  | { kind: 'fault'; detail: string };

export type BackgroundRequest = { id: number } & (CompareTask | ReadTask);
export type BackgroundReply =
  | { id: number; ok: true; answer: Compared | FileRead }
  | { id: number; ok: false; trouble: Trouble };
