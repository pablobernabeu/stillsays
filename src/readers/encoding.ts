/**
 * Plain text files do not say how they are encoded. Byte order marks, zero
 * bytes and valid UTF-8 settle most cases. What is left was saved as 'ANSI',
 * where the same byte is a different letter in each region, so the language
 * of the document decides and the text itself can overrule it.
 */

import type { LangCode } from '../engine/types.ts';
import { ReadError } from './errors.ts';

const SAMPLE_BYTES = 8192;

const REGIONS: Readonly<Record<string, readonly LangCode[]>> = {
  'windows-1250': ['pl', 'cs', 'sk', 'hu', 'ro', 'sl', 'hr', 'bs', 'sq'],
  'windows-1251': ['ru', 'uk', 'bg', 'be', 'mk', 'sr'],
  'windows-1253': ['el'],
  'windows-1254': ['tr', 'az'],
  'windows-1255': ['he', 'yi'],
  'windows-1256': ['ar', 'fa', 'ur', 'ps', 'ckb'],
  'windows-1257': ['lt', 'lv', 'et'],
  'windows-1258': ['vi'],
  gb18030: ['zh'],
};

const OTHER_SCRIPT = new Set(['windows-1251', 'windows-1253', 'windows-1255', 'windows-1256', 'gb18030']);

/** Letters of Central Europe that show as signs when read as Western text. */
const SIGN_INSIDE_WORD = /\p{L}[³¹¿£¾¼º¯¥][\p{Ll}]/u;
const POUNDS = /£ ?\d/;

export function detectEncoding(bytes: Uint8Array, lang: LangCode): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  return sixteenBit(bytes) ?? (isMostlyUtf8(bytes) ? 'utf-8' : regional(bytes, lang));
}

export function decodeText(bytes: Uint8Array, lang: LangCode): string {
  const text = new TextDecoder(detectEncoding(bytes, lang)).decode(bytes);
  const broken = text.match(/[\u0000-\u0008\u000e-\u001f\ufffd]/g)?.length ?? 0;
  if (broken > 2 && broken * 100 > text.length) throw new ReadError('damaged', 'this is not plain text');
  return text;
}

/**
 * In 16-bit text at least the spaces and line ends have a zero byte, always
 * on the same side. Eight-bit text has no zero bytes at all.
 */
function sixteenBit(bytes: Uint8Array): string | undefined {
  const sample = bytes.subarray(0, SAMPLE_BYTES);
  const zeros = [0, 0];
  for (let at = 0; at < sample.length; at++) {
    if (sample[at] === 0) zeros[at % 2] = (zeros[at % 2] ?? 0) + 1;
  }
  const [first = 0, second = 0] = zeros;
  if (Math.max(first, second) * 50 < sample.length / 2) return undefined;
  if (second > first * 10) return 'utf-16le';
  if (first > second * 10) return 'utf-16be';
  return undefined;
}

/** One damaged letter in a long text should not turn all the others wrong. */
function isMostlyUtf8(bytes: Uint8Array): boolean {
  const text = new TextDecoder('utf-8').decode(bytes);
  const broken = text.match(/\ufffd/g)?.length ?? 0;
  if (broken === 0) return true;
  const whole = text.match(/[^\u0000-\u007f\ufffd]/g)?.length ?? 0;
  return whole > broken * 2;
}

function regional(bytes: Uint8Array, lang: LangCode): string {
  const expected = Object.entries(REGIONS).find(([, languages]) => languages.includes(lang))?.[0] ?? 'windows-1252';
  if (isMostlyAccented(bytes)) {
    if (OTHER_SCRIPT.has(expected)) return expected;
    // The most common pair of letters in Arabic, the article, is C7 E1.
    return hasPair(bytes, 0xc7, 0xe1) ? 'windows-1256' : 'windows-1251';
  }
  const western = new TextDecoder('windows-1252').decode(bytes);
  if (SIGN_INSIDE_WORD.test(western)) {
    return OTHER_SCRIPT.has(expected) || expected === 'windows-1252' ? 'windows-1250' : expected;
  }
  // No Central European code page has a pound sign.
  if (expected === 'windows-1250' && POUNDS.test(western)) return 'windows-1252';
  return OTHER_SCRIPT.has(expected) ? 'windows-1252' : expected;
}

/** True of text in a script other than Latin, where nearly every letter is. */
function isMostlyAccented(bytes: Uint8Array): boolean {
  let plain = 0;
  let accented = 0;
  for (const byte of bytes.subarray(0, SAMPLE_BYTES)) {
    if (byte >= 0xc0) accented++;
    else if ((byte | 0x20) >= 0x61 && (byte | 0x20) <= 0x7a) plain++;
  }
  return accented > plain;
}

function hasPair(bytes: Uint8Array, first: number, second: number): boolean {
  for (let at = bytes.indexOf(first); at >= 0; at = bytes.indexOf(first, at + 1)) {
    if (bytes[at + 1] === second) return true;
  }
  return false;
}
