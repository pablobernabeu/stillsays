/**
 * Turns the HTML body of a GOV.UK page into simple Markdown: headings,
 * paragraphs, list items and table rows. The readers of StillSays take Word
 * files, plain text and Markdown, not HTML, so this stands in for a person who
 * copies the page and pastes it. Only the visible text is kept. Images are left
 * out, and a link keeps its words without its address, as a paste would.
 *
 * The conversion is deliberately plain, so that both sides of a pair go through
 * exactly the same steps. It is the conversion of the pilot of 19 December 2026,
 * so that the pairs read there and the pairs read here were prepared alike.
 *
 * Its output is frozen as well. bench/data/leaflets.json keeps a checksum of
 * the text made from every page, and bench/leaflets.ts refuses a text that
 * comes out otherwise. A change here would make every kept text that it
 * touches fail that check, and the published counts could no longer be made
 * again. That holds even for a change that mends a fault, such as named
 * entities with digits ('&frac12;'), which are left as they stand.
 */

type Kind = 'heading' | 'paragraph' | 'item' | 'row';

interface Block {
  kind: Kind;
  level?: number;
  text: string;
  cells?: string[];
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', pound: '£', euro: '€', copy: '©', reg: '®', deg: '°', middot: '·', bull: '•', times: '×', shy: '',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/** Tags whose content is never shown as text. */
const HIDDEN = new Set(['script', 'style', 'svg', 'noscript', 'template', 'iframe', 'button', 'select', 'nav', 'form']);
/** Tags that end a paragraph, unless they sit inside a list item or a table cell. */
const BREAKS = new Set([
  'p', 'div', 'section', 'article', 'blockquote', 'address', 'dd', 'dt', 'dl', 'figure', 'figcaption', 'header', 'footer', 'aside',
  'main', 'details', 'summary', 'hr',
]);

export function htmlToMarkdown(html: string): string {
  const blocks: Block[] = [];
  let current: Block | undefined;
  let hidden: string | undefined;
  let hiddenDepth = 0;
  let items = 0;
  let row: string[] | undefined;
  let cell: string[] | undefined;

  const flush = (): void => {
    if (current) {
      current.text = current.text.replace(/\s+/g, ' ').trim();
      if (current.text) blocks.push(current);
    }
    current = undefined;
  };
  const start = (kind: Kind, level?: number): void => {
    flush();
    current = level === undefined ? { kind, text: '' } : { kind, level, text: '' };
  };
  const add = (text: string): void => {
    if (cell) {
      cell.push(text);
      return;
    }
    current ??= { kind: items > 0 ? 'item' : 'paragraph', text: '' };
    current.text += text;
  };

  for (const token of html.replace(/<!--[\s\S]*?-->/g, '').split(/(<[^>]*>)/)) {
    if (!token) continue;
    if (token[0] !== '<') {
      if (!hidden) add(decodeEntities(token));
      continue;
    }
    const match = /^<\s*(\/?)\s*([a-zA-Z0-9]+)/.exec(token);
    if (!match) continue;
    const closing = match[1] === '/';
    const tag = match[2]!.toLowerCase();
    if (hidden) {
      if (tag === hidden) hiddenDepth += closing ? -1 : token.endsWith('/>') ? 0 : 1;
      if (hiddenDepth === 0) hidden = undefined;
      continue;
    }
    if (!closing && HIDDEN.has(tag)) {
      if (!token.endsWith('/>')) [hidden, hiddenDepth] = [tag, 1];
      continue;
    }
    if (/^h[1-6]$/.test(tag)) {
      if (closing) flush();
      else start('heading', Number(tag[1]));
    } else if (tag === 'li') {
      if (closing) {
        flush();
        items = Math.max(0, items - 1);
      } else {
        items++;
        start('item');
      }
    } else if (tag === 'ul' || tag === 'ol' || tag === 'table') {
      flush();
    } else if (tag === 'tr') {
      if (closing) {
        if (row?.some(Boolean)) blocks.push({ kind: 'row', text: row.join(' | '), cells: row });
        row = undefined;
      } else {
        flush();
        row = [];
      }
    } else if (tag === 'td' || tag === 'th') {
      if (closing) {
        if (row && cell) row.push(cell.join('').replace(/\s+/g, ' ').trim().replace(/\|/g, '/'));
        cell = undefined;
      } else {
        cell = [];
      }
    } else if (tag === 'br') {
      add(' ');
    } else if (BREAKS.has(tag)) {
      if (cell || (items > 0 && current?.kind === 'item')) add(' ');
      else flush();
    }
    // Inline tags (a, span, strong, em, abbr, sup, sub, img and others) keep only their words.
  }
  flush();
  return serialise(blocks);
}

function serialise(blocks: readonly Block[]): string {
  const lines: string[] = [];
  let previous: Kind | undefined;
  for (const block of blocks) {
    if (block.kind === 'row') {
      const cells = block.cells ?? [];
      if (previous !== 'row') lines.push('', `| ${cells.join(' | ')} |`, `|${' --- |'.repeat(Math.max(1, cells.length))}`);
      else lines.push(`| ${cells.join(' | ')} |`);
    } else if (block.kind === 'item') {
      if (previous !== 'item') lines.push('');
      lines.push(`- ${block.text}`);
    } else if (block.kind === 'heading') {
      lines.push('', `${'#'.repeat(Math.min(6, block.level ?? 2))} ${block.text}`);
    } else {
      lines.push('', block.text);
    }
    previous = block.kind;
  }
  return `${lines.join('\n').trim()}\n`;
}
