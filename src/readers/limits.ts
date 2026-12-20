/**
 * A crafted file of a few kilobytes can unpack to gigabytes, so size on disk
 * is no protection. These limits keep the work on any file to about a second.
 * They are about twice what the page compares, so that a real document that is
 * too long is refused by the page, which can say what its own limit is.
 */

import { ReadError } from './errors.ts';

export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** All the parts that are read, together. A document of 1,000 pages stays far below this. */
export const MAX_UNPACKED_BYTES = 48 * 1024 * 1024;

/** A Word file has some twenty parts and one more for each picture. */
export const MAX_ENTRIES = 10_000;

export const MAX_ELEMENTS = 2_000_000;
export const MAX_CHARACTERS = 4_000_000;
export const MAX_BLOCKS = 100_000;

/** Counts the text read so far, over all the stories of one file. */
export class TextMeter {
  #characters = 0;
  #blocks = 0;

  add(characters: number): void {
    this.#characters += characters;
    this.#blocks++;
    if (this.#characters > MAX_CHARACTERS || this.#blocks > MAX_BLOCKS) {
      throw new ReadError('too-large', 'more text than any comparison could use');
    }
  }
}
