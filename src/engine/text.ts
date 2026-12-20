/**
 * Normalised text that remembers where every character came from. The rules
 * read the normalised form, and every position they report refers to the text
 * as the reader sees it.
 */
import type { LangCode } from './types.ts';

export interface MappedText {
  source: string;
  text: string;
  /** For each UTF-16 unit of `text`, where its source begins and ends. */
  starts: number[];
  ends: number[];
}

/** Languages in which a zero-width non-joiner separates parts of a word. */
const PERSO_ARABIC = new Set(['ar', 'ur', 'fa', 'prs', 'ps', 'ckb', 'sd', 'ug']);

/**
 * Characters that show nothing and only guide layout: soft hyphens, joiners,
 * direction marks and the Arabic tatweel.
 */
const INVISIBLE = /[\u00AD\u061C\u0640\u200B\u200D-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/u;

/** Arabic short vowels, which careful writers add and most leave out. */
const ARABIC_VOWEL = /[\u064B-\u0652\u0670]/u;

const FIXED: Record<string, string> = {
  // Arabic marks for decimals, thousands and percentages, and the Arabic comma.
  '\u066B': '.',
  '\u066C': ',',
  '\u066A': '%',
  '\u060C': ',',
  '’': "'",
  'ʼ': "'",
  // Hyphens that look like '-', and the minus sign.
  '\u2010': '-',
  '\u2011': '-',
  '−': '-',
  // Nukta signs are often left out, and their code points vary between keyboards.
  '\u093C': '',
  '\u09BC': '',
  '\u0A3C': '',
  // Hindi writers use candrabindu and anusvara interchangeably.
  '\u0901': '\u0902',
  // Cedilla forms of the Romanian letters, from older keyboards.
  'ş': 'ș',
  'Ş': 'Ș',
  'ţ': 'ț',
  'Ţ': 'Ț',
};

const BY_LANGUAGE: Record<string, Record<string, string>> = {
  ar: { 'ى': 'ي' },
  ur: { 'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ه': 'ہ' },
  fa: { 'ي': 'ی', 'ى': 'ی', 'ك': 'ک' },
  // Turkish does use the cedilla, and its dotted capital has no simple lower case.
  tr: { 'ş': 'ş', 'Ş': 'Ş', 'İ': 'i' },
};

const DIGIT = /\p{Nd}/u;

/** Value of a decimal digit in any script, or -1. */
export function digitValue(character: string): number {
  const code = character.codePointAt(0) ?? 0;
  if (code >= 48 && code <= 57) return code - 48;
  if (code < 128 || !DIGIT.test(character)) return -1;
  // Unicode encodes decimal digits in unbroken runs of ten.
  let first = code;
  while (DIGIT.test(String.fromCodePoint(first - 1))) first -= 1;
  return (code - first) % 10;
}

function replacement(character: string, lang: LangCode): string {
  const digit = digitValue(character);
  if (digit >= 0) return String(digit);
  const own = BY_LANGUAGE[lang]?.[character];
  if (own !== undefined) return own;
  const fixed = FIXED[character];
  if (fixed !== undefined) return fixed;
  if (character === '\u200C') return PERSO_ARABIC.has(lang) ? ' ' : '';
  if (INVISIBLE.test(character) || ARABIC_VOWEL.test(character)) return '';
  const code = character.codePointAt(0) ?? 0;
  // Full-width Latin letters, digits and signs in Chinese, Japanese and Korean.
  if (code >= 0xff01 && code <= 0xff5e) return String.fromCodePoint(code - 0xfee0);
  return character;
}

const CLUSTER = /\P{M}\p{M}*|\p{M}+/gu;
const ASCII_ONLY = /^[\x00-\x7F]*$/;

export function normalise(source: string, lang: LangCode): MappedText {
  const starts: number[] = [];
  const ends: number[] = [];
  if (ASCII_ONLY.test(source)) {
    for (let i = 0; i < source.length; i += 1) {
      starts.push(i);
      ends.push(i + 1);
    }
    return { source, text: source, starts, ends };
  }
  let text = '';
  for (const match of source.matchAll(CLUSTER)) {
    const cluster = match[0];
    const at = match.index;
    const composed = cluster.length === 1 && cluster < '\u0080' ? cluster : cluster.normalize('NFC');
    const unchanged = composed === cluster;
    let offset = 0;
    for (const character of composed) {
      const out = replacement(character, lang);
      // Once composition has changed a cluster, its parts cannot be told
      // apart, so each part points at the whole cluster.
      const start = unchanged ? at + offset : at;
      const end = unchanged ? start + character.length : at + cluster.length;
      for (let unit = 0; unit < out.length; unit += 1) {
        starts.push(start);
        ends.push(end);
      }
      text += out;
      offset += character.length;
    }
  }
  return { source, text, starts, ends };
}

/** Position in the source of a stretch of the normalised text. */
export function sourceSpan(mapped: MappedText, start: number, end: number): { start: number; end: number } {
  const from = mapped.starts[start];
  const to = mapped.ends[end - 1];
  if (from === undefined || to === undefined || end <= start) {
    return { start: mapped.source.length, end: mapped.source.length };
  }
  return { start: from, end: to };
}

/** Lower case without accents, for comparing names and shared roots. */
export function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

export const WORD_START = '(?<![\\p{L}\\p{M}\\p{N}])';
export const WORD_END = '(?![\\p{L}\\p{M}\\p{N}])';

const MORE_LETTERS = "[\\p{L}\\p{M}']*";

/** A list entry such as 'lack*'. */
const BEGINNING = /^[^ *_~]+\*$/;

/** Any word except those that complete a French negation, as in 'ne dit pas que'. */
const ANY_WORD = "(?!(?:pas|plus|jamais|rien|aucune?)(?![\\p{L}']))[\\p{L}\\p{M}']+";

/**
 * Regular expression source for a list of words divided by '|'. A space stands
 * for any spaces or a hyphen, '*' for any further letters, '_' for one word and
 * '~' for a few words.
 */
export function wordPattern(list: string, lang: LangCode): string {
  const entries = [...new Set(list.split('|').map((entry) => normalise(entry, lang).text))];
  const pattern = (entry: string): string =>
    entry
      .replace(/[.+?^${}()[\]\\/]/g, '\\$&')
      .replace(/ /g, '[\\s\\-]+')
      .replace(/\*/g, MORE_LETTERS)
      .replace(/~/g, '(?:_[\\s\\-]+){0,6}?_')
      .replace(/_/g, ANY_WORD);
  // Phrases come first, so that 'two thirds' wins over 'two', and longer ones
  // before shorter, so that French 'dix-sept' wins over 'dix'. The beginnings
  // of words share one ending, since a set of letters is slow to compile.
  entries.sort((a, b) => b.length - a.length);
  const phrases = entries.filter((entry) => entry.includes(' '));
  const words = entries.filter((entry) => !entry.includes(' ') && !BEGINNING.test(entry));
  const beginnings = entries.filter((entry) => BEGINNING.test(entry)).map((entry) => pattern(entry.slice(0, -1)));
  const parts = [...phrases, ...words].map(pattern);
  if (beginnings.length > 0) parts.push(`(?:${beginnings.join('|')})${MORE_LETTERS}`);
  return parts.join('|');
}

const directions = new Set(['ar', 'ur', 'fa', 'prs', 'ps', 'ckb', 'sd', 'ug', 'he', 'yi', 'dv', 'syr']);

export function textDirection(lang: LangCode): 'ltr' | 'rtl' {
  return directions.has(lang.toLowerCase().split('-')[0] ?? '') ? 'rtl' : 'ltr';
}
