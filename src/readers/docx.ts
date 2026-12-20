/** Word files (.docx) to blocks of text, without any library. */

import type { Block, DocumentInput, LangCode } from '../engine/types.ts';
import { openWordPackage, PREFIXES, type Part, type WordPackage } from './docx-package.ts';
import { StoryReader, type DocumentFacts } from './docx-story.ts';
import { Styles } from './docx-styles.ts';
import { ReadError } from './errors.ts';
import { MAX_FILE_BYTES, TextMeter } from './limits.ts';
import { XmlReader } from './xml.ts';

const PAGE_FIELD = /\b(?:NUM)?PAGES?\b/;

/**
 * Reads the body, the text boxes after the paragraph that holds them, and
 * the footnotes and endnotes at the end. Tracked changes are read as if they
 * had been accepted. Headers and footers are left out, because their place in
 * the text is unclear and they repeat, and a note says so if they hold text.
 */
export async function readDocx(bytes: ArrayBuffer, lang: LangCode): Promise<DocumentInput> {
  if (bytes.byteLength > MAX_FILE_BYTES) throw new ReadError('too-large');
  const word = await openWordPackage(new Uint8Array(bytes));
  const facts: DocumentFacts = {
    styles: new Styles((await word.related('styles'))?.xml),
    notes: new Set(),
    footnotes: [],
    endnotes: [],
    meter: new TextMeter(),
  };

  const blocks = readBody(word.main, facts);
  const footnotes = readNotes(await word.related('footnotes'), 'w:footnote', facts.footnotes, facts);
  const endnotes = readNotes(await word.related('endnotes'), 'w:endnote', facts.endnotes, facts);
  for (const block of [...footnotes, ...endnotes]) blocks.push(block);
  if (blocks.length === 0) throw new ReadError('empty', 'no text in the document');
  if (await hasTextAround(word, facts)) facts.notes.add('headers-footers-ignored');
  return facts.notes.size > 0 ? { lang, blocks, notes: [...facts.notes].sort() } : { lang, blocks };
}

function readBody(main: Part, facts: DocumentFacts): Block[] {
  const reader = new XmlReader(main.xml, PREFIXES);
  if (reader.root().name !== 'w:document') {
    throw new ReadError('not-a-docx', 'the main part is not a Word document', 'other');
  }
  const story = new StoryReader(reader, main.links, facts);
  reader.children(({ name }) => {
    if (name === 'w:body') story.read('body');
  });
  return story.blocks;
}

async function hasTextAround(word: WordPackage, facts: DocumentFacts): Promise<boolean> {
  for (const type of ['header', 'footer']) {
    try {
      for await (const part of word.allRelated(type)) {
        if (saysSomething(part, facts)) return true;
      }
    } catch (error) {
      // The body was read, so a broken header is no reason to refuse the file.
      if (error instanceof ReadError) return true;
      throw error;
    }
  }
  return false;
}

/** 'Page 2 of 5' is in most footers, and a note about it would only distract. */
function saysSomething(part: Part, facts: DocumentFacts): boolean {
  const reader = new XmlReader(part.xml, PREFIXES);
  reader.root();
  const story = new StoryReader(reader, part.links, { ...facts, notes: new Set(), footnotes: [], endnotes: [] });
  story.read('body');
  const text = story.blocks.map((block) => block.text).join(' ');
  return /\p{Nd}/u.test(text) || (text.match(/\p{L}+/gu) ?? []).length > (PAGE_FIELD.test(part.xml) ? 2 : 0);
}

/**
 * Notes follow the order of their references. One without a reference is left
 * out: Word keeps notes in the file after their reference has been deleted.
 */
function readNotes(part: Part | undefined, element: string, references: string[], facts: DocumentFacts): Block[] {
  if (!part || references.length === 0) return [];
  const wanted = new Set(references);
  const reader = new XmlReader(part.xml, PREFIXES);
  reader.root();
  const byId = new Map<string, Block[]>();
  reader.children(({ name, attributes }) => {
    const id = attributes.get('w:id');
    if (name !== element || id === undefined || !wanted.has(id)) return;
    const story = new StoryReader(reader, part.links, facts);
    story.read('footnote');
    byId.set(id, story.blocks);
  });
  return [...wanted].flatMap((id) => byId.get(id) ?? []);
}
