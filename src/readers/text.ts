/** Pasted text, text files and simple Markdown to blocks. */

import type { Block, BlockKind, DocumentInput, LangCode } from '../engine/types.ts';
import { cleanBlock } from './clean.ts';
import { ReadError } from './errors.ts';
import { MAX_CHARACTERS } from './limits.ts';
import { hasImage, plainText } from './markdown.ts';
import {
  bulletLength,
  confirmedMarkers,
  headingText,
  isPipeRow,
  isTableRule,
  pipeCells,
  ruleCharacter,
} from './text-marks.ts';
import { continues, joint, wrapWidth } from './text-wrap.ts';

const LINE_END = /\r\n|[\n\r\u0085\u2028\u2029]/;
const QUOTE_MARK = /^\s{0,3}(?:>\s?)+/;
/** The same marks, but without the '>' of '>18 years: 2 tablets', which belongs to the figure. */
const SPACED_MARK = /^\s{0,3}(?:>\s|>(?!\p{Sc}?\p{Nd}))+/u;
/** An email that sets no space after its marks, where '>3 May' may open a quoted line. */
const TIGHT_QUOTE = /^\s{0,3}>+\p{L}/mu;
const FENCE = /^\s*(?:```|~~~)/;
/** Two spaces at the end of a line ask for a line break in Markdown. */
const MEANT_BREAK = /\S {2,}$/;

export function readText(text: string, lang: LangCode): DocumentInput {
  if (text.length > MAX_CHARACTERS) throw new ReadError('too-large', 'more text than any comparison could use');
  const mark = TIGHT_QUOTE.test(text) ? QUOTE_MARK : SPACED_MARK;
  const lines = text
    .replace(/\f/g, '\n\n')
    .split(LINE_END)
    .map((line) => line.replace(/^\ufeff/, '').replace(mark, ''))
    .filter((line) => !FENCE.test(line));
  const raw = new BlockBuilder(lines, lang).build();
  const blocks = raw
    .map(({ kind, text: marked }) => ({ kind, text: cleanBlock(plainText(marked)) }))
    .filter((block) => block.text);
  if (blocks.length === 0) throw new ReadError('empty', 'no text');
  return raw.some((block) => hasImage(block.text)) ? { lang, blocks, notes: ['images-ignored'] } : { lang, blocks };
}

class BlockBuilder {
  readonly #lines: readonly string[];
  readonly #width: number;
  /** Lengths of the markers that only their neighbours can confirm, by line. */
  readonly #markers: Map<number, number>;
  readonly #blocks: Block[] = [];
  /** The last line of the block that may still grow, as it was written. */
  #openLine: string | undefined;

  constructor(lines: readonly string[], lang: LangCode) {
    this.#lines = lines;
    this.#width = wrapWidth(lines);
    this.#markers = confirmedMarkers(lines, lang);
  }

  build(): Block[] {
    for (let at = 0; at < this.#lines.length; ) at += this.#readAt(at);
    return this.#blocks;
  }

  /** Reads what starts at a line and returns the number of lines it took. */
  #readAt(at: number): number {
    const line = this.#lines[at] ?? '';
    const tableLines = this.#readTable(at);
    if (tableLines > 0) return tableLines;

    const heading = headingText(line);
    const rule = ruleCharacter(line);
    const marker = bulletLength(line) || (this.#markers.get(at) ?? 0);
    if (!line.trim()) this.#openLine = undefined;
    else if (heading !== undefined) this.#addClosed('heading', heading);
    else if (rule) this.#readRule(rule, at);
    else if (marker) this.#start('list-item', line, marker);
    else if (this.#openLine === undefined) this.#start('paragraph', line);
    else this.#continueWith(line);
    return 1;
  }

  #start(kind: BlockKind, line: string, skip = 0): void {
    this.#blocks.push({ kind, text: line.slice(skip).trimEnd() });
    this.#openLine = line;
  }

  #addClosed(kind: BlockKind, text: string): void {
    this.#blocks.push({ kind, text });
    this.#openLine = undefined;
  }

  #continueWith(line: string): void {
    const block = this.#blocks.at(-1);
    const before = this.#openLine ?? '';
    // Only the last line is looked at, because a block can grow to a whole book.
    if (block && MEANT_BREAK.test(before)) block.text += `\n${line.trimEnd()}`;
    else if (block && continues(before, line, this.#width)) block.text += joint(before, line) + line.trim();
    else return this.#start('paragraph', line);
    this.#openLine = line;
  }

  /** A line of dashes makes a heading of a single line right above it. */
  #readRule(rule: string, at: number): void {
    const block = this.#blocks.at(-1);
    const single = !this.#lines[at - 2]?.trim();
    if (block?.kind === 'paragraph' && this.#openLine !== undefined && single && '-='.includes(rule)) {
      block.kind = 'heading';
    }
    this.#openLine = undefined;
  }

  /** Adds the cells of a table that starts here. Returns its lines, or 0. */
  #readTable(at: number): number {
    const first = this.#lines[at] ?? '';
    const ruled = isTableRule(this.#lines[at + 1] ?? '');
    const piped = this.#rowsFrom(at, ruled ? (line) => line.includes('|') : isPipeRow);
    for (const line of piped) {
      if (!isTableRule(line)) this.#addCells(pipeCells(line));
    }
    if (piped.length > 0) return piped.length;

    // Word and Excel put tabs between the cells of a copied table.
    const tabs = tabCount(first);
    if (tabs === 0 || bulletLength(first) || this.#markers.has(at)) return 0;
    const tabbed = this.#rowsFrom(at, (line) => tabCount(line) === tabs);
    if (tabbed.length < 2) return 0;
    for (const line of tabbed) this.#addCells(line.split('\t'));
    return tabbed.length;
  }

  #rowsFrom(at: number, isRow: (line: string) => boolean): readonly string[] {
    let end = at;
    while (this.#lines[end]?.trim() && isRow(this.#lines[end] ?? '')) end++;
    return this.#lines.slice(at, end);
  }

  #addCells(cells: string[]): void {
    for (const cell of cells) this.#addClosed('table-cell', cell);
  }
}

function tabCount(line: string): number {
  return line.split('\t').length - 1;
}
