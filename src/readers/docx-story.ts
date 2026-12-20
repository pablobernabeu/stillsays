/**
 * Reads one story of a Word file, which is Word's name for a separate run of
 * text: the body, a footnote or a text box. Elements that are not named here
 * are skipped with all they contain.
 */

import type { Block, BlockKind, ReaderNote } from '../engine/types.ts';
import { cleanBlock } from './clean.ts';
import { fieldLink, FieldStack, isLayoutField } from './docx-fields.ts';
import { ParagraphText } from './docx-paragraph.ts';
import { isOn, readProperty, type OwnProperties, type Styles } from './docx-styles.ts';
import type { TextMeter } from './limits.ts';
import { symbolRun, symbolText } from './symbols.ts';
import type { XmlElement, XmlReader } from './xml.ts';

/** What all stories of one document share. */
export interface DocumentFacts {
  styles: Styles;
  notes: Set<ReaderNote>;
  /** Footnotes and endnotes in the order in which the text refers to them. */
  footnotes: string[];
  endnotes: string[];
  meter: TextMeter;
}

/** The place of a story fixes the kind of its blocks, except in the body. */
type Place = 'body' | 'table-cell' | 'footnote';

interface RunFormat {
  hidden: boolean;
  raised: boolean;
  font: string;
}

const LINE_END = /[\r\n]/;

const RAISED: Readonly<Record<string, string>> = {
  0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻',
};

export class StoryReader {
  readonly blocks: Block[] = [];
  readonly #xml: XmlReader;
  readonly #links: ReadonlyMap<string, string>;
  readonly #facts: DocumentFacts;
  readonly #fields = new FieldStack();
  #paragraph = new ParagraphText();
  #textBoxes: Block[] = [];
  /** Text of a paragraph whose end mark was deleted, so it joins the next one. */
  #carried = '';

  constructor(xml: XmlReader, links: ReadonlyMap<string, string>, facts: DocumentFacts) {
    this.#xml = xml;
    this.#links = links;
    this.#facts = facts;
  }

  /** Reads the paragraphs and tables inside the element opened last. */
  read(place: Place): void {
    this.#readBlocks(place);
    this.#settleCarried(place);
  }

  /** At the end of a story or cell there is no next paragraph to join. */
  #settleCarried(place: Place): void {
    this.#addBlock(this.#carried, place === 'body' ? 'paragraph' : place);
    this.#carried = '';
  }

  #readBlocks(place: Place): void {
    this.#xml.children((element) => this.#readBlockElement(element, place));
  }

  #readBlockElement({ name }: XmlElement, place: Place): void {
    switch (name) {
      case 'w:p':
        return this.#readParagraph(place);
      case 'w:tbl':
        this.#settleCarried(place);
        return this.#readBlocks(place === 'footnote' ? place : 'table-cell');
      case 'w:tr':
        return this.#readUnlessDeleted('w:trPr', 'w:del', place);
      case 'w:tc':
        this.#readUnlessDeleted('w:tcPr', 'w:cellDel', place);
        return this.#settleCarried(place);
      case 'w:sdt':
      case 'w:sdtContent':
      case 'w:customXml':
        return this.#readBlocks(place);
      case 'w:ins':
      case 'w:moveTo':
        this.#facts.notes.add('tracked-changes-accepted');
        return this.#readBlocks(place);
      case 'w:del':
      case 'w:moveFrom':
        this.#facts.notes.add('tracked-changes-accepted');
        return;
      case 'mc:AlternateContent':
        return this.#readAlternative(() => this.#readBlocks(place));
    }
  }

  /** A row or cell says in its properties, which come first, that it is gone. */
  #readUnlessDeleted(properties: string, deletion: string, place: Place): void {
    let deleted = false;
    this.#xml.children((element) => {
      if (element.name === properties) {
        this.#xml.children(({ name }) => {
          if (name === deletion) deleted = true;
          if (['w:ins', 'w:del', 'w:cellIns', 'w:cellDel'].includes(name)) {
            this.#facts.notes.add('tracked-changes-accepted');
          }
        });
      } else if (!deleted) {
        this.#readBlockElement(element, place);
      }
    });
  }

  /**
   * The same content is often stored twice, once for current and once for
   * older programs. Only the first is read, so nothing appears double.
   */
  #readAlternative(read: () => void): void {
    let done = false;
    this.#xml.children(({ name }) => {
      if (done || (name !== 'mc:Choice' && name !== 'mc:Fallback')) return;
      done = true;
      read();
    });
  }

  #readParagraph(place: Place): void {
    this.#paragraph = new ParagraphText();
    this.#textBoxes = [];
    const own: OwnProperties = {};
    let markDeleted = false;
    this.#xml.children((element) => {
      if (element.name === 'w:pPr') markDeleted = this.#readParagraphProperties(own);
      else this.#readInline(element);
    });
    this.#fields.endParagraph();

    const text = this.#carried + this.#paragraph.finish();
    const textBoxes = this.#textBoxes;
    this.#textBoxes = [];
    this.#carried = markDeleted ? text : '';
    if (!markDeleted) this.#addBlock(text, place === 'body' ? this.#kindOf(own) : place);
    for (const block of textBoxes) this.blocks.push(block);
  }

  /** Returns true when the end of the paragraph was deleted or moved away. */
  #readParagraphProperties(own: OwnProperties): boolean {
    let markDeleted = false;
    this.#xml.children((element) => {
      if (element.name !== 'w:rPr') {
        Object.assign(own, readProperty(this.#xml, element));
        return;
      }
      this.#xml.children(({ name }) => {
        if (name === 'w:del' || name === 'w:moveFrom') markDeleted = true;
        else if (name !== 'w:ins' && name !== 'w:moveTo') return;
        this.#facts.notes.add('tracked-changes-accepted');
      });
    });
    return markDeleted;
  }

  #kindOf(own: OwnProperties): BlockKind {
    const { heading, list } = this.#facts.styles.traits(own);
    return heading ? 'heading' : list ? 'list-item' : 'paragraph';
  }

  #addBlock(raw: string, kind: BlockKind): void {
    const text = cleanBlock(raw);
    if (!text) return;
    this.#facts.meter.add(text.length);
    this.blocks.push({ kind, text });
  }

  #append(text: string): void {
    if (this.#fields.textIsVisible) this.#paragraph.append(text);
  }

  #readInlines(): void {
    this.#xml.children((element) => this.#readInline(element));
  }

  #readInline({ name, attributes }: XmlElement): void {
    switch (name) {
      case 'w:r':
        return this.#readRun();
      case 'w:hyperlink':
        return this.#readHyperlink(attributes);
      case 'w:fldSimple':
        return this.#readSimpleField(attributes.get('w:instr') ?? '');
      case 'w:ins':
      case 'w:moveTo':
        this.#facts.notes.add('tracked-changes-accepted');
        return this.#readInlines();
      case 'w:del':
      case 'w:moveFrom':
        this.#facts.notes.add('tracked-changes-accepted');
        return;
      case 'w:commentRangeStart':
        this.#facts.notes.add('comments-ignored');
        return;
      case 'w:sdt':
      case 'w:sdtContent':
      case 'w:smartTag':
      case 'w:customXml':
      case 'w:bdo':
      case 'w:dir':
        return this.#readInlines();
      case 'm:oMath':
      case 'm:oMathPara':
        return this.#readEquation();
      case 'mc:AlternateContent':
        return this.#readAlternative(() => this.#readInlines());
    }
  }

  #readHyperlink(attributes: ReadonlyMap<string, string>): void {
    const target = this.#links.get(attributes.get('r:id') ?? '');
    if (target === undefined) return this.#readInlines();
    const place = attributes.get('w:anchor');
    this.#readLink(place ? `${target}#${place}` : target);
  }

  #readSimpleField(instruction: string): void {
    if (isLayoutField(instruction)) return;
    const address = fieldLink(instruction);
    if (address === undefined) this.#readInlines();
    else this.#readLink(address);
  }

  #readLink(address: string): void {
    this.#paragraph.openLink(address);
    this.#readInlines();
    this.#paragraph.closeLink();
  }

  #readRun(): void {
    const format: RunFormat = { hidden: false, raised: false, font: '' };
    this.#xml.children((element) => {
      if (element.name === 'w:rPr') this.#readRunFormat(format);
      else this.#readRunContent(element, format);
    });
  }

  #readRunFormat(format: RunFormat): void {
    this.#xml.children(({ name, attributes }) => {
      const value = attributes.get('w:val');
      if (name === 'w:vanish') format.hidden = isOn(value);
      if (name === 'w:vertAlign') format.raised = value === 'superscript';
      if (name === 'w:rFonts') format.font = attributes.get('w:ascii') ?? '';
    });
  }

  #readRunContent({ name, attributes }: XmlElement, format: RunFormat): void {
    const show = (text: string): void => {
      if (!format.hidden) this.#append(text);
    };
    switch (name) {
      case 'w:t': {
        const text = symbolRun(format.font, visibleSpaces(this.#xml.text()));
        return show(format.raised ? raiseDigits(text) : text);
      }
      case 'w:tab':
      case 'w:ptab':
        return show('\t');
      case 'w:br':
      case 'w:cr':
        return show('\n');
      case 'w:noBreakHyphen':
        return show('-');
      case 'w:sym':
        return show(symbolText(attributes.get('w:font') ?? '', attributes.get('w:char') ?? ''));
      case 'w:instrText':
        return this.#fields.addInstruction(this.#xml.text());
      case 'w:fldChar':
        return this.#readFieldMark(attributes.get('w:fldCharType'));
      case 'w:footnoteReference':
        this.#facts.footnotes.push(attributes.get('w:id') ?? '');
        return;
      case 'w:endnoteReference':
        this.#facts.endnotes.push(attributes.get('w:id') ?? '');
        return;
      case 'w:commentReference':
        this.#facts.notes.add('comments-ignored');
        return;
      case 'w:drawing':
      case 'w:pict':
      case 'w:object':
        return this.#readDrawing();
      case 'w:ruby':
        return this.#readRuby();
      case 'mc:AlternateContent':
        return this.#readAlternative(() =>
          this.#xml.children((element) => this.#readRunContent(element, format)),
        );
    }
  }

  #readFieldMark(mark: string | undefined): void {
    if (mark === 'begin') this.#fields.begin();
    if (mark === 'separate') {
      const address = this.#fields.separate();
      if (address !== undefined) this.#paragraph.openLink(address);
    }
    if (mark === 'end' && this.#fields.end()) this.#paragraph.closeLink();
  }

  /** Reading aids above the characters would repeat the text they explain. */
  #readRuby(): void {
    this.#xml.children(({ name }) => {
      if (name === 'w:rubyBase') this.#readInlines();
    });
  }

  #readDrawing(): void {
    this.#xml.children(({ name }) => {
      if (name === 'w:txbxContent') return this.#readTextBox();
      if (name === 'mc:AlternateContent') return this.#readAlternative(() => this.#readDrawing());
      if (['pic:pic', 'v:imagedata', 'c:chart', 'dgm:relIds'].includes(name)) {
        this.#facts.notes.add('images-ignored');
      }
      this.#readDrawing();
    });
  }

  #readTextBox(): void {
    const box = new StoryReader(this.#xml, this.#links, this.#facts);
    box.read('body');
    if (box.blocks.length === 0) return;
    this.#facts.notes.add('text-boxes-included');
    for (const block of box.blocks) this.#textBoxes.push(block);
  }

  /**
   * Writes an equation on one line. Without the signs, a half would read as
   * 12 and ten to the power of six as 106.
   */
  #readEquation(): void {
    this.#xml.children(({ name }) => {
      switch (name) {
        case 'm:t':
          return this.#append(this.#xml.text());
        case 'm:d':
          this.#append('(');
          this.#readEquation();
          return this.#append(')');
        case 'm:den':
          this.#append('/');
          return this.#readEquation();
        case 'm:sup':
          this.#append('^');
          return this.#readEquation();
        case 'm:sub':
          this.#append('_');
          return this.#readEquation();
        case 'w:del':
        case 'w:moveFrom':
          this.#facts.notes.add('tracked-changes-accepted');
          return;
        default:
          if (!name.endsWith('Pr')) this.#readEquation();
      }
    });
  }
}

/**
 * By the letter of the standard, outer spaces count only if the element says
 * so. Files converted from PDF say it once for the whole document or not at
 * all, and their words would run together, so only line breaks and the
 * indentation around them are taken as layout of the XML.
 */
function visibleSpaces(text: string): string {
  if (!LINE_END.test(text)) return text;
  const inner = text.trim();
  const start = text.length - text.trimStart().length;
  const before = text.slice(0, start);
  const after = text.slice(start + inner.length);
  return (
    (LINE_END.test(before) ? '' : before) +
    inner.replace(/[\r\n]+/g, ' ') +
    (LINE_END.test(after) ? '' : after)
  );
}

/** Keeps '10' and a raised '6' from reading as 106. Letters stay as they are. */
function raiseDigits(text: string): string {
  return /^[-+−]?[0-9]+$/.test(text) ? text.replace(/./g, (sign) => RAISED[sign] ?? sign) : text;
}
