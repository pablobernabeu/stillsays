/**
 * Fields are Word's computed text, stored as an instruction and its last
 * result. The result is what a reader sees. Page numbers are the exception:
 * they follow the layout, so they differ between any two versions and would
 * raise a false alarm on every line of a table of contents.
 */

import { ReadError } from './errors.ts';

const LAYOUT_FIELD = /^\s*(?:PAGE|PAGEREF|NUMPAGES|SECTION|SECTIONPAGES)\b/i;
const LINK_FIELD = /^\s*HYPERLINK\s+(?!\\)(?:"([^"]*)"|(\S+))/i;
/** Fields inside fields, as in an address that is put together from several. */
const DEEPEST_FIELD = 100;
const LINK_PLACE = /\\l\s+"([^"]*)"/i;

export function isLayoutField(instruction: string): boolean {
  return LAYOUT_FIELD.test(instruction);
}

export function fieldLink(instruction: string): string | undefined {
  const match = LINK_FIELD.exec(instruction);
  if (!match) return undefined;
  const place = LINK_PLACE.exec(instruction)?.[1];
  return (match[1] ?? match[2] ?? '').replaceAll('\\\\', '\\') + (place ? `#${place}` : '');
}

interface OpenField {
  instruction: string;
  inResult: boolean;
  hidden: boolean;
  isLink: boolean;
}

/** Fields can be nested and can run across paragraphs. */
export class FieldStack {
  readonly #open: OpenField[] = [];

  get textIsVisible(): boolean {
    return this.#open.every((field) => field.inResult && !field.hidden);
  }

  addInstruction(text: string): void {
    const field = this.#open.at(-1);
    if (field && !field.inResult) field.instruction += text;
  }

  begin(): void {
    if (this.#open.length >= DEEPEST_FIELD) throw new ReadError('damaged', 'fields that never end');
    this.#open.push({ instruction: '', inResult: false, hidden: false, isLink: false });
  }

  /** Returns the address when the result that starts here is a link. */
  separate(): string | undefined {
    const field = this.#open.at(-1);
    if (!field || field.inResult) return undefined;
    field.inResult = true;
    field.hidden = isLayoutField(field.instruction);
    const address = fieldLink(field.instruction);
    field.isLink = address !== undefined;
    return address;
  }

  /** Returns true when the field that ends here was a link. */
  end(): boolean {
    return this.#open.pop()?.isLink ?? false;
  }

  /**
   * An instruction never leaves its paragraph. If one seems to, its end is
   * missing, and without this step the rest of the document would vanish.
   */
  endParagraph(): void {
    for (const field of this.#open) field.inResult = true;
  }
}
