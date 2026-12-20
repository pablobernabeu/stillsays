/** Takes simple Markdown marks out of one block, as chatbots write them. */

import { linkTail } from './links.ts';

const IMAGE = /!\[([^[\]]*)\]\([^()\s]*(?:\s{1,9}"[^"]*")?\)/g;
const LINK = /\[([^[\]]+)\]\(\s{0,9}<?([^()<>\s]*(?:\([^()\s]*\)[^()<>\s]*)*)>?(?:\s{1,9}"[^"]*")?\s{0,9}\)/g;
const BARE_LINK = /<((?:https?:\/\/|mailto:)[^<>\s]+)>/g;
const CODE = /`([^`\n]+)`/g;
const LINE_BREAK = /<br\s*\/?>/gi;
const ESCAPED = /\\([\\`*_{}[\]()#+\-.!|>~])/g;

/**
 * Marks count only where they hug a word, so '5 * 3', 'file_name' and a lone
 * asterisk for a note stay as they are.
 */
const EMPHASIS: readonly RegExp[] = [
  /(?<![\p{L}\p{N}*])\*{1,3}(?=[^\s*])([^*\n]*[^\s*])\*{1,3}(?![\p{L}\p{N}*])/gu,
  /(?<![\p{L}\p{N}_])_{1,3}(?=[^\s_])([^\n]{0,400}?[^\s_])_{1,3}(?![\p{L}\p{N}_])/gu,
];

export function hasImage(text: string): boolean {
  return text.search(IMAGE) >= 0;
}

export function plainText(markdown: string): string {
  let text = markdown
    .replace(IMAGE, '')
    .replace(LINK, (_, label: string, address: string) => label + linkTail(label, address))
    .replace(BARE_LINK, (_, address: string) => address.replace(/^mailto:/, ''))
    .replace(LINE_BREAK, '\n')
    .replace(CODE, '$1');
  for (const mark of EMPHASIS) text = text.replace(mark, '$1');
  return text.replace(ESCAPED, '$1');
}
