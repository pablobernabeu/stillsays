/** Recognises list markers, headings, rules and table rows in lines of text. */

import type { LangCode } from '../engine/types.ts';

/** '+' and dashes before a figure may be a sign, so those need a neighbour. */
const BULLET = /^\s*(?:[*•◦▪‣·●○■\uf0b7]\s+|[-+–—]\s+(?!\p{Nd})|o\t)/u;
const DASHED = /^\s*([-–—])\s+(?=(\p{Nd})?)/u;
/** '- 5 °C' under '- 10 °C' is a table of frosts and not a list. */
const ONLY_A_FIGURE = /^\p{Nd}[\p{Nd}.,]*\s*(?:%|°\s*[CF]?|[CF]|degrees?)?\s*$/u;
/** A list may run over several lines before its next item. */
const FARTHEST_NEIGHBOUR = 10;

/**
 * '1.' and '1)' are written in most languages, '1.-' in Spanish, '1-' and
 * '1ـ' in Arabic, '1।' in Hindi and Bengali, '1۔' in Urdu and '1、' in
 * Chinese. After these no figure may follow, because '1 - 2 tablets' above
 * '2 - 3 tablets' is a table of doses.
 */
const ORDINAL = new RegExp(
  '^\\s*(?:' +
    [
      '\\((\\p{Nd}{1,3}|[a-z]|[ivx]{2,5})\\)\\s+',
      '(\\p{Nd}{1,3}|[a-z]|[ivx]{2,5})[.)]\\s+',
      '(\\p{Nd}{1,3})(?:(?:\\.| ?)[-–ـ]\\s+|[।۔、．）]\\s*)(?![\\s\\p{Nd}])',
    ].join('|') +
    ')',
  'u',
);
const HEADING = /^ {0,3}#{1,6}\s+(\S.*)$/;
const RULE = /^\s*([-*_=])(?:\s*\1){2,}\s*$/;
const TABLE_RULE = /^\s*(?:\|\s*)?:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const PIPE_ROW = /^\s*\|.*\|\s*$/;

/** Code points of the digit zero in the scripts that the page offers. */
const ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xbe6];

export function bulletLength(line: string): number {
  return BULLET.exec(line)?.[0].length ?? 0;
}

export function headingText(line: string): string | undefined {
  const text = HEADING.exec(line)?.[1]?.trimEnd();
  if (text === undefined) return undefined;
  // Some close a heading with the marks that opened it, as in '## Cost ##'.
  let end = text.length;
  while (text[end - 1] === '#') end--;
  return end === 0 || /\s/.test(text[end - 1] ?? '') ? text.slice(0, end) : text;
}

export function ruleCharacter(line: string): string | undefined {
  return RULE.exec(line)?.[1];
}

export function isTableRule(line: string): boolean {
  return line.includes('|') && TABLE_RULE.test(line);
}

export function isPipeRow(line: string): boolean {
  return PIPE_ROW.test(line);
}

export function pipeCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/);
}

interface Candidate {
  line: number;
  length: number;
  /** A marker such as 'i)' can be a letter or a Roman figure. */
  readings: [style: string, value: number][];
}

/**
 * Finds the markers that a line alone cannot prove, and returns the length of
 * each by line: figures and letters, and dashes before a figure.
 */
export function confirmedMarkers(lines: readonly string[], lang: LangCode): Map<number, number> {
  return new Map([...dashMarkers(lines), ...ordinalMarkers(lines, lang)]);
}

/** '- 2 photos' is an item where the line before or after it is one too. */
function dashMarkers(lines: readonly string[]): Map<number, number> {
  const dashed = lines.flatMap((line, at) => {
    const match = DASHED.exec(line);
    if (!match) return [];
    const length = match[0].length;
    const doubtful = match[2] !== undefined;
    if (doubtful && ONLY_A_FIGURE.test(line.slice(length))) return [];
    return [{ at, length, doubtful, dash: match[1] }];
  });
  const found = new Map<number, number>();
  dashed.forEach(({ at, length, doubtful, dash }, place) => {
    const confirmed = [dashed[place - 1], dashed[place + 1]].some(
      (other) => other && other.dash === dash && Math.abs(other.at - at) <= FARTHEST_NEIGHBOUR,
    );
    if (doubtful && confirmed) found.set(at, length);
  });
  return found;
}

/**
 * Taking a figure out of the text is risky, so a marker counts only if the one
 * before or after it in the same style is its neighbour, and '1. Mai' is left
 * alone in languages that write dates in that way.
 */
function ordinalMarkers(lines: readonly string[], lang: LangCode): Map<number, number> {
  const months = monthNames(lang);
  const candidates: Candidate[] = [];
  lines.forEach((line, at) => {
    const match = ORDINAL.exec(line);
    if (!match) return;
    const rest = line.slice(match[0].length).toLowerCase();
    if (months.some((month) => rest.startsWith(month))) return;
    candidates.push({ line: at, length: match[0].length, readings: readingsOf(match.slice(1).find(Boolean) ?? '') });
  });

  const found = new Map<number, number>();
  const last = new Map<string, { value: number; candidate: Candidate }>();
  for (const candidate of candidates) {
    for (const [style, value] of candidate.readings) {
      const previous = last.get(style);
      if (previous && value === previous.value + 1) {
        found.set(previous.candidate.line, previous.candidate.length);
        found.set(candidate.line, candidate.length);
      }
      last.set(style, { value, candidate });
    }
  }
  return found;
}

function readingsOf(marker: string): Candidate['readings'] {
  if (/^\p{Nd}/u.test(marker)) {
    return [['figure', [...marker].reduce((sum, digit) => sum * 10 + digitValue(digit), 0)]];
  }
  const readings: Candidate['readings'] = [];
  if (marker.length === 1) readings.push(['letter', marker.charCodeAt(0) - 96]);
  if (/^[ivx]+$/.test(marker)) readings.push(['roman', romanValue(marker)]);
  return readings;
}

function digitValue(digit: string): number {
  const code = digit.codePointAt(0) ?? 0;
  const zero = ZEROS.find((start) => code >= start && code < start + 10);
  return zero === undefined ? Number.NaN : code - zero;
}

function romanValue(figure: string): number {
  const values = [...figure].map((letter) => ({ i: 1, v: 5, x: 10 })[letter] ?? 0);
  return values.reduce((sum, value, at) => sum + (value < (values[at + 1] ?? 0) ? -value : value), 0);
}

function monthNames(lang: LangCode): string[] {
  try {
    const format = new Intl.DateTimeFormat(lang, { month: 'long', day: 'numeric', timeZone: 'UTC' });
    return Array.from({ length: 12 }, (_, month) => {
      const parts = format.formatToParts(Date.UTC(2026, month, 1));
      return (parts.find((part) => part.type === 'month')?.value ?? '').toLowerCase();
    }).filter((name) => /\p{L}{2}/u.test(name));
  } catch {
    return [];
  }
}
