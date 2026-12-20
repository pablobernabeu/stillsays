/**
 * Removes what a reader cannot see and what would split a word or a figure in
 * two: soft hyphens, zero-width spaces, byte order marks and control
 * characters. Non-breaking spaces stay, because they mark thousands in
 * several languages, and so do joiners and direction marks, because Persian,
 * Urdu and Hindi spelling depends on them.
 */
const INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u200b\u2060\ufeff]/g;

/** Half of a surrogate pair, which no later step could encode. */
const HALF_CHARACTER = /\p{Surrogate}/gu;

/** A hyphen that only forbids a line break reads as a plain hyphen. */
const NON_BREAKING_HYPHEN = /\u2011/g;

/**
 * Text of one block. Line breaks and tabs inside it are kept as single '\n'
 * and '\t', because the two sides of either are separate items: joining
 * '3' and '500' across a tab would make a new figure.
 */
export function cleanBlock(text: string): string {
  return text
    .replace(HALF_CHARACTER, '\ufffd')
    .replace(INVISIBLE, '')
    .replace(NON_BREAKING_HYPHEN, '-')
    .replace(/ {2,}/g, ' ')
    .replace(/ *\t[ \t]*/g, '\t')
    .replace(/[ \t]*\n\s*/g, '\n')
    .trim();
}
