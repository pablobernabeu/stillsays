/**
 * A small pull parser for the XML inside Word files. `DOMParser` is not used
 * because it is missing in Node and builds a tree many times larger than the
 * file. The parser is strict: anything that is not well formed is an error,
 * and a document type is refused, because Word never writes one and entities
 * declared there can expand without end.
 */

import { ReadError } from './errors.ts';
import { MAX_ELEMENTS } from './limits.ts';

/** Deeper nesting than any real document, and shallow enough to recurse on. */
const MAX_DEPTH = 256;

export interface XmlElement {
  /** Prefix from the caller's table and local name, such as 'w:p'. */
  name: string;
  attributes: ReadonlyMap<string, string>;
}

/** Namespace address to the prefix that the caller uses for it. */
export type Prefixes = Readonly<Record<string, string>>;

type Event = { type: 'open'; element: XmlElement } | { type: 'close' } | { type: 'text'; text: string };

/** Prefixes declared by one element. They hold for all it contains. */
interface Scope {
  declared: ReadonlyMap<string, string>;
  outer?: Scope;
}

interface OpenTag {
  raw: string;
  scope: Scope;
}

const SPACE = '[ \\t\\r\\n]';
const NAME = '[^ \\t\\r\\n<>/="\'&!?]+';
const OPEN_TAG = new RegExp(`<(${NAME})`, 'y');
const CLOSE_TAG = new RegExp(`</(${NAME})${SPACE}*>`, 'y');
const ATTRIBUTE = new RegExp(`${SPACE}+(${NAME})${SPACE}*=${SPACE}*(?:"([^<"]*)"|'([^<']*)')`, 'y');
const TAG_END = new RegExp(`${SPACE}*(/?)>`, 'y');
const FORBIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/;
const ENTITY = /&(?:#x([0-9a-fA-F]{1,6})|#([0-9]{1,7})|([a-z]+));|&/g;
const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace';
const OUTERMOST: Scope = { declared: new Map([['xml', XML_NAMESPACE]]) };

export class XmlReader {
  readonly #source: string;
  readonly #prefixes: Prefixes;
  readonly #open: OpenTag[] = [];
  #at = 0;
  #closePending = false;
  #elements = 0;

  constructor(source: string, prefixes: Prefixes) {
    if (FORBIDDEN.test(source)) throw malformed('a character that XML does not allow');
    this.#source = source;
    this.#prefixes = prefixes;
  }

  /** Moves to the root element and returns it. */
  root(): XmlElement {
    const event = this.#next();
    if (event?.type !== 'open') throw malformed('no root element');
    return event.element;
  }

  /**
   * Visits the children of the element that was opened last. Whatever a
   * handler leaves unread is skipped, so ignoring an element takes no code.
   */
  children(onElement: (element: XmlElement) => void, onText?: (text: string) => void): void {
    const depth = this.#open.length;
    for (;;) {
      const event = this.#next();
      if (!event) throw malformed('the file ends too early');
      if (event.type === 'close') return;
      if (event.type === 'text') {
        onText?.(event.text);
        continue;
      }
      onElement(event.element);
      while (this.#open.length > depth) this.#next();
    }
  }

  /** The text directly inside the element that was opened last. */
  text(): string {
    let text = '';
    this.children(
      () => undefined,
      (piece) => {
        text += piece;
      },
    );
    return text;
  }

  #next(): Event | undefined {
    if (this.#closePending) {
      this.#closePending = false;
      this.#open.pop();
      return { type: 'close' };
    }
    const source = this.#source;
    while (this.#at < source.length) {
      if (source[this.#at] !== '<') {
        const text = this.#readText();
        if (this.#open.length > 0) return { type: 'text', text };
        if (text.trim()) throw malformed('text outside the root element');
      } else if (source.startsWith('<!--', this.#at)) {
        this.#skipPast('-->', 4);
      } else if (source.startsWith('<?', this.#at)) {
        this.#skipPast('?>', 2);
      } else if (source.startsWith('<![CDATA[', this.#at) && this.#open.length > 0) {
        const start = this.#at + 9;
        this.#skipPast(']]>', 9);
        return { type: 'text', text: source.slice(start, this.#at - 3) };
      } else if (source.startsWith('<!', this.#at)) {
        throw malformed('a document type declaration');
      } else if (source[this.#at + 1] === '/') {
        this.#readCloseTag();
        return { type: 'close' };
      } else {
        return { type: 'open', element: this.#readOpenTag() };
      }
    }
    if (this.#open.length > 0) throw malformed('the file ends too early');
    return undefined;
  }

  #skipPast(ending: string, from: number): void {
    const end = this.#source.indexOf(ending, this.#at + from);
    if (end < 0) throw malformed(`no '${ending}'`);
    this.#at = end + ending.length;
  }

  #readText(): string {
    const next = this.#source.indexOf('<', this.#at);
    const end = next < 0 ? this.#source.length : next;
    const text = this.#source.slice(this.#at, end);
    this.#at = end;
    return decodeEntities(text);
  }

  #match(pattern: RegExp): RegExpExecArray | null {
    pattern.lastIndex = this.#at;
    const match = pattern.exec(this.#source);
    if (match) this.#at = pattern.lastIndex;
    return match;
  }

  #readCloseTag(): void {
    const raw = this.#match(CLOSE_TAG)?.[1];
    if (raw === undefined || this.#open.pop()?.raw !== raw) throw malformed('tags that do not match');
  }

  #readOpenTag(): XmlElement {
    const raw = this.#match(OPEN_TAG)?.[1];
    if (raw === undefined) throw malformed('a broken tag');
    if (this.#open.length === 0 && this.#elements > 0) throw malformed('a second root element');
    if (this.#open.length >= MAX_DEPTH) throw malformed('nesting that is too deep');
    if (++this.#elements > MAX_ELEMENTS) throw new ReadError('too-large', 'too many XML elements');

    const written = new Map<string, string>();
    const declared = new Map<string, string>();
    for (let match = this.#match(ATTRIBUTE); match; match = this.#match(ATTRIBUTE)) {
      const name = match[1] as string;
      const value = decodeEntities(match[2] ?? match[3] ?? '');
      if (written.has(name)) throw malformed('an attribute given twice');
      written.set(name, value);
      if (name === 'xmlns') declared.set('', value);
      else if (name.startsWith('xmlns:')) declared.set(name.slice(6), value);
    }
    const end = this.#match(TAG_END);
    if (!end) throw malformed('a broken tag');

    const outer = this.#open.at(-1)?.scope ?? OUTERMOST;
    const scope = declared.size > 0 ? { declared, outer } : outer;
    const attributes = new Map<string, string>();
    for (const [name, value] of written) {
      attributes.set(name.includes(':') ? this.#canonical(name, scope) : name, value);
    }
    this.#open.push({ raw, scope });
    this.#closePending = end[1] === '/';
    return { name: this.#canonical(raw, scope), attributes };
  }

  /** Programs may choose any prefix, so names are resolved by namespace. */
  #canonical(raw: string, scope: Scope): string {
    const colon = raw.indexOf(':');
    const prefix = colon < 0 ? '' : raw.slice(0, colon);
    const local = raw.slice(colon + 1);
    if (prefix === 'xmlns') return raw;
    const namespace = namespaceOf(prefix, scope);
    if (namespace === undefined) {
      if (prefix) throw malformed(`the undeclared prefix '${prefix}'`);
      return local;
    }
    if (namespace === XML_NAMESPACE) return `xml:${local}`;
    const known = this.#prefixes[namespace];
    return known === undefined ? `?:${local}` : known ? `${known}:${local}` : local;
  }
}

function namespaceOf(prefix: string, innermost: Scope): string | undefined {
  for (let scope: Scope | undefined = innermost; scope; scope = scope.outer) {
    const address = scope.declared.get(prefix);
    if (address !== undefined) return address;
  }
  return undefined;
}

/** Text of an XML part. Word writes UTF-8, and the standard also allows UTF-16. */
export function decodeXml(bytes: Uint8Array): string {
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw malformed('text in an unknown encoding');
  }
}

function decodeEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(ENTITY, (_, hex?: string, decimal?: string, name?: string) => {
    const character = name
      ? Object.hasOwn(NAMED, name) && NAMED[name]
      : codePoint(hex ? Number.parseInt(hex, 16) : decimal ? Number.parseInt(decimal, 10) : 0);
    if (!character) throw malformed('an unknown entity');
    return character;
  });
}

function codePoint(value: number): string | undefined {
  if (value > 0x10ffff || (value >= 0xd800 && value <= 0xdfff)) return undefined;
  const character = String.fromCodePoint(value);
  return FORBIDDEN.test(character) ? undefined : character;
}

function malformed(what: string): ReadError {
  return new ReadError('damaged', `the XML contains ${what}`);
}
