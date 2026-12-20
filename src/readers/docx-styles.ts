/**
 * Which paragraph styles are headings or lists. Word translates the
 * identifiers of its styles ('Ttulo1', 'berschrift1') and keeps the names in
 * English, so headings are recognised by name and outline level.
 */

import { PREFIXES } from './docx-package.ts';
import { XmlReader, type XmlElement } from './xml.ts';

const HEADING_NAME = /^(?:heading ?[1-9]|title|subtitle)$/i;

/** Outline levels run from 0 to 8, and 9 stands for body text. */
const BODY_TEXT_LEVEL = 9;

/** A style rests on a handful of others. In a damaged file it may rest on itself. */
const LONGEST_CHAIN = 50;

export interface ParagraphTraits {
  heading: boolean;
  list: boolean;
}

interface Style {
  name: string;
  basedOn?: string;
  outline?: number;
  list?: boolean;
}

/** What paragraph properties say for themselves. Absent means inherited. */
export interface OwnProperties {
  style?: string;
  outline?: number;
  list?: boolean;
}

export class Styles {
  readonly #styles = new Map<string, Style>();
  #default: string | undefined;

  constructor(xml?: string) {
    if (xml === undefined) return;
    const reader = new XmlReader(xml, PREFIXES);
    reader.root();
    reader.children((element) => {
      if (element.name === 'w:style') this.#readStyle(reader, element);
    });
  }

  #readStyle(reader: XmlReader, { attributes }: XmlElement): void {
    const id = attributes.get('w:styleId');
    const type = attributes.get('w:type') ?? 'paragraph';
    if (id === undefined || type !== 'paragraph') return;
    if (isOn(attributes.get('w:default') ?? '0')) this.#default = id;
    const style: Style = { name: id };
    reader.children((child) => {
      const value = child.attributes.get('w:val');
      if (child.name === 'w:name' && value) style.name = value;
      else if (child.name === 'w:basedOn' && value) style.basedOn = value;
      else if (child.name === 'w:pPr') {
        reader.children((property) => Object.assign(style, readProperty(reader, property)));
      }
    });
    this.#styles.set(id, style);
  }

  traits(own: OwnProperties): ParagraphTraits {
    let { outline, list } = own;
    let named = false;
    let id = own.style ?? this.#default;
    for (let step = 0; id !== undefined && step < LONGEST_CHAIN; step++) {
      const style: Style = this.#styles.get(id) ?? { name: id };
      named ||= HEADING_NAME.test(style.name);
      outline ??= style.outline;
      list ??= style.list;
      id = style.basedOn;
    }
    return { heading: outline === undefined ? named : outline < BODY_TEXT_LEVEL, list: list ?? false };
  }
}

/** Reads the properties that decide whether a paragraph is a heading or a list. */
export function readProperty(reader: XmlReader, { name, attributes }: XmlElement): OwnProperties {
  if (name === 'w:pStyle') return { style: attributes.get('w:val') };
  if (name === 'w:outlineLvl') return { outline: Number(attributes.get('w:val') ?? BODY_TEXT_LEVEL) };
  if (name !== 'w:numPr') return {};
  let list = true;
  reader.children((child) => {
    // The number 0 takes a paragraph out of the list that its style sets.
    if (child.name === 'w:numId' && child.attributes.get('w:val') === '0') list = false;
  });
  return { list };
}

/** Word's on and off values. A property without a value is on. */
export function isOn(value: string | undefined): boolean {
  return value === undefined || !['0', 'false', 'off', 'none'].includes(value);
}
