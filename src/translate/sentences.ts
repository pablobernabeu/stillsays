/** Prepares sentences for the engine, which is trained on clean, short text. */

/**
 * Longest text given to the engine at once, in characters. Beyond about 128
 * tokens the engine drops the rest without a word, and the comparison would
 * then report a missing passage. In tests with news text in 26 languages the
 * first losses came at about 315 characters in Gujarati and Turkish and at
 * 440 or more in most others. Chinese has a lower limit, because a token
 * there can be a single character.
 */
const LONGEST_PIECE = 260;
const LONGEST_CHINESE_PIECE = 110;

const TAG = /<!--[^]*?-->|<\/?[a-z][^<>]{0,300}>/gi;
/** Soft hyphens, zero-width spaces and direction marks break words up. */
const INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;
const HALF_CHARACTER = /\p{Surrogate}/gu;
const ADDRESS = /\S+[@/]\S*|(?:[\w-]+\.)+[a-z]{2,}/gi;
/** Dotted or underscored lines in forms, which the engine would draw at length. */
const FORM_LINE = /([_.\-\u2013\u2014=*\u00b7\u2026\uff3f])(?:\s*\1){3,}/g;
const CLAUSE_END = /[,;:.!?)\u2013\u2014\u060c\u061b\u061f\u06d4\u0964\u3001\u3002\uff0c\uff1b]\s*(?=\S)/g;

export function cleanSentence(text: string): string {
  return text
    .replace(TAG, ' ')
    .replace(HALF_CHARACTER, ' ')
    .replace(INVISIBLE, '')
    .replace(FORM_LINE, ' … ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** False for figures, signs and addresses, which the engine can only spoil. */
export function hasWords(text: string): boolean {
  return /\p{L}/u.test(text.replace(ADDRESS, ''));
}

export function longestPiece(text: string): number {
  return /\p{Script=Han}/u.test(text) ? LONGEST_CHINESE_PIECE : LONGEST_PIECE;
}

export function splitLong(text: string, longest = longestPiece(text)): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > longest) {
    const cut = cutPoint(rest, longest);
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  pieces.push(rest);
  return pieces.filter(Boolean);
}

/** The last clause end in the second half, or the last space, or the limit. */
function cutPoint(text: string, longest: number): number {
  const start = text.slice(0, longest + 1);
  const clauses = [...start.matchAll(CLAUSE_END)].map((match) => match.index + match[0].length);
  const clause = clauses.filter((at) => at >= longest / 2).at(-1);
  if (clause) return clause;
  const space = start.lastIndexOf(' ');
  if (space > 0) return space;
  // Stay out of the middle of a character that takes two units.
  return /[\udc00-\udfff]/.test(text[longest] ?? '') ? longest - 1 : longest;
}
