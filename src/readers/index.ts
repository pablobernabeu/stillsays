/** The readers as the page uses them. */

import type { DocumentInput, LangCode } from '../engine/types.ts';
import { recogniseFormat } from './docx-package.ts';
import { readDocx } from './docx.ts';
import { decodeText } from './encoding.ts';
import { ReadError } from './errors.ts';
import { MAX_FILE_BYTES } from './limits.ts';
import { readText } from './text.ts';
import { looksLikeZip } from './zip.ts';

export { readDocx } from './docx.ts';
export { ReadError, type FoundFormat, type ReadErrorCode } from './errors.ts';
export { MAX_FILE_BYTES } from './limits.ts';
export { readText } from './text.ts';

export interface NamedBytes {
  name: string;
  bytes: ArrayBuffer;
}

/** For the `accept` attribute of a file field. */
export const ACCEPTED_FILES = '.docx,.txt,.md,.markdown';

const TEXT_NAME = /(?:\.(?:txt|text|md|markdown)|^[^.]+)$/i;

/**
 * Reads a chosen file. What the file contains decides before its name does,
 * because a renamed file is common and its name proves nothing.
 */
export async function readFile(file: File | NamedBytes, lang: LangCode): Promise<DocumentInput> {
  // A large file is refused before it is brought into memory. `bytes` cannot
  // tell the two kinds apart, because a `File` has a method of that name.
  const chosen = 'arrayBuffer' in file;
  if ((chosen ? file.size : file.bytes.byteLength) > MAX_FILE_BYTES) throw new ReadError('too-large');
  const buffer = chosen ? await file.arrayBuffer() : file.bytes;
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) throw new ReadError('empty', 'the file has no content');
  if (looksLikeZip(bytes) || recogniseFormat(bytes) || !TEXT_NAME.test(file.name)) return readDocx(buffer, lang);
  return readText(decodeText(bytes, lang), lang);
}
