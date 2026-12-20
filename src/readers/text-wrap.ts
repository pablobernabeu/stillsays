/**
 * E-mails and text files often break lines at a fixed width, while text
 * copied from Word has one line for each paragraph and addresses have short
 * lines that belong apart. A break is taken as a wrap only where the next
 * word would not have fitted.
 */

/** Lines longer than this were not wrapped by a program. */
const WIDEST_WRAP = 100;
const NARROWEST_WRAP = 40;

const ENDS_SENTENCE = /[.!?:;\u061f\u06d4\u0964\u3002\uff01\uff1f]["'\u2019\u201d)\]]*$/;
const LONG_WORD = /[!-~]{30,}/;
const CHINESE = /[\p{Script=Han}\u3000-\u303f\uff00-\uff65]/u;

/** The width at which the text was wrapped, or 0 when it was not. */
export function wrapWidth(lines: readonly string[]): number {
  const breaks: [string, string][] = [];
  lines.forEach((line, at) => {
    const next = lines[at + 1];
    if (line.trim() && next?.trim()) breaks.push([line, next]);
  });
  // A long web address sticks out of a wrapped text and says nothing of it.
  const usable = breaks.map(([line]) => line).filter((line) => line.length <= WIDEST_WRAP && !LONG_WORD.test(line));
  const width = usable.reduce((longest, line) => Math.max(longest, line.length), 0);
  if (width < NARROWEST_WRAP) return 0;

  const wrapped = breaks.filter(([line, next]) => wouldNotFit(line, next, width));
  const cased = lines.some((line) => /\p{Lu}/u.test(line) && /\p{Ll}/u.test(line));
  // Separate lines of similar length nearly all start with a capital letter.
  const convincing = cased
    ? wrapped.some(([, next]) => startsInLowerCase(next))
    : wrapped.length * 2 >= breaks.length;
  return convincing ? width : 0;
}

export function continues(line: string, next: string, width: number): boolean {
  if (width > 0 && line.length <= WIDEST_WRAP && wouldNotFit(line, next, width)) return true;
  return line.length >= NARROWEST_WRAP && startsInLowerCase(next) && !ENDS_SENTENCE.test(line.trimEnd());
}

/**
 * What stands between a line and the one that continues it. Chinese is written
 * without spaces, and a hyphen already joins its word.
 */
export function joint(line: string, next: string): '' | ' ' {
  const end = line.trimEnd().slice(-2);
  const tight = (CHINESE.test(end.at(-1) ?? '') && CHINESE.test(next.trimStart()[0] ?? '')) || /\p{L}-$/u.test(end);
  return tight ? '' : ' ';
}

function wouldNotFit(line: string, next: string, width: number): boolean {
  const start = next.trimStart();
  const word = CHINESE.test(start[0] ?? '') ? start.slice(0, 1) : (/^\S+/.exec(start)?.[0] ?? '');
  return line.trimEnd().length + 1 + word.length > width;
}

function startsInLowerCase(line: string): boolean {
  return /^\s*["'\u2018\u201c(]?\p{Ll}/u.test(line);
}
