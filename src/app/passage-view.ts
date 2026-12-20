/** Shows passages of the user's documents, with the facts marked in them. */

import { textDirection } from '../engine/text.ts';
import type { LangCode, Segment, Span } from '../engine/types.ts';
import { el } from './dom.ts';
import { OTHER_LANGUAGE } from './languages.ts';

/** 'joined' facts agree, 'broken' ones differ and 'lost' ones have no counterpart. */
type MarkKind = 'joined' | 'broken' | 'lost';

export interface Mark {
  id: string;
  span: Span;
  kind: MarkKind;
}

/** Attributes that let browsers and screen readers treat a text as its language. */
export function languageProps(lang: LangCode): { lang?: string; dir: string } {
  return lang === OTHER_LANGUAGE ? { dir: 'auto' } : { lang, dir: textDirection(lang) };
}

/**
 * Cuts a text at its marks. Where two overlap, as 'cannot' is both a negative
 * and a word of obligation, the one that differs wins.
 */
function markedText(text: string, marks: Mark[], found: Map<string, HTMLElement>): (Node | string)[] {
  const chosen: Mark[] = [];
  const byWeight = [...marks].sort((a, b) => Number(a.kind === 'joined') - Number(b.kind === 'joined'));
  for (const mark of byWeight) {
    const free = chosen.every(({ span }) => mark.span.end <= span.start || span.end <= mark.span.start);
    if (free && mark.span.end > mark.span.start) chosen.push(mark);
  }
  chosen.sort((a, b) => a.span.start - b.span.start);
  const parts: (Node | string)[] = [];
  let at = 0;
  for (const { id, span, kind } of chosen) {
    parts.push(text.slice(at, span.start));
    const whole = span.start === 0 && span.end === text.length;
    const node = el('mark', { class: `fact fact-${kind}${whole ? ' fact-whole' : ''}` }, text.slice(span.start, span.end));
    if (!found.has(id)) found.set(id, node);
    parts.push(node);
    at = span.end;
  }
  parts.push(text.slice(at));
  return parts.filter((part) => part !== '');
}

/** As many cells as it takes to reach the name of a row, in the tables that letters have. */
const CELLS_BEFORE = 2;

/** The cells that stand just before a cell. None for other passages, which say by themselves what they are about. */
export function cellsBefore(segments: Segment[], ids: number[]): Segment[] {
  const [first] = ids;
  if (first === undefined || ids.some((id) => segments[id]?.kind !== 'table-cell')) return [];
  const before: Segment[] = [];
  for (let id = first - 1; before.length < CELLS_BEFORE && segments[id]?.kind === 'table-cell'; id -= 1) before.unshift(segments[id]!);
  return before;
}

export interface Passage {
  node: HTMLElement;
  /** The first element of each mark, by its id. */
  marks: Map<string, HTMLElement>;
}

/** Sentences of one block run on, and each new block starts a new line. */
export function passage(segments: Segment[], ids: number[], lang: LangCode, marks: Mark[]): Passage {
  const found = new Map<string, HTMLElement>();
  const node = el('div', { class: 'passage', ...languageProps(lang) });
  let block: { index: number; line: HTMLElement } | undefined;
  for (const id of ids) {
    const segment = segments[id];
    if (!segment) continue;
    if (block?.index !== segment.block) {
      block = { index: segment.block, line: el('p', { class: `block block-${segment.kind}` }) };
      node.append(block.line);
    } else block.line.append(' ');
    block.line.append(...markedText(segment.text, marks.filter(({ span }) => span.segment === id), found));
  }
  return { node, marks: found };
}
