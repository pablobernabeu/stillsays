/** Builds small Word files for the tests, with a writer of its own for the zip. */

import { crc32, deflateRawSync } from 'node:zlib';

export interface ZipPart {
  name: string;
  content: string | Uint8Array;
  /** Default: compressed. */
  stored?: boolean;
  /** Overrides for hostile files. */
  flags?: number;
  method?: number;
  crc?: number;
  claimedSize?: number;
}

export function zip(parts: ZipPart[]): ArrayBuffer {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const part of parts) {
    const raw = typeof part.content === 'string' ? encoder.encode(part.content) : part.content;
    const packed = part.stored ? raw : new Uint8Array(deflateRawSync(raw));
    const name = encoder.encode(part.name);
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(part.flags ?? 0, 2);
    shared.writeUInt16LE(part.method ?? (part.stored ? 0 : 8), 4);
    shared.writeUInt32LE(part.crc ?? crc32(raw), 10);
    shared.writeUInt32LE(packed.length, 14);
    shared.writeUInt32LE(part.claimedSize ?? raw.length, 18);
    shared.writeUInt16LE(name.length, 22);

    const local = Buffer.concat([Buffer.from('PK\x03\x04'), shared, name, packed]);
    const central = Buffer.alloc(46);
    central.write('PK\x01\x02', 'latin1');
    central.writeUInt16LE(20, 4);
    shared.copy(central, 6);
    central.writeUInt32LE(offset, 42);
    locals.push(local);
    directory.push(central, name);
    offset += local.length;
  }
  const size = directory.reduce((sum, piece) => sum + piece.length, 0);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(parts.length, 8);
  end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, ...directory, end])).buffer;
}

export const NAMESPACES = [
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"',
  'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"',
  'xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"',
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"',
  'xmlns:v="urn:schemas-microsoft-com:vml"',
].join(' ');

const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships';

export interface WordParts {
  /** What goes inside `w:body`. */
  body: string;
  styles?: string;
  footnotes?: string;
  endnotes?: string;
  headers?: string[];
  footers?: string[];
  /** External addresses by relationship id. */
  links?: Record<string, string>;
  footnoteLinks?: Record<string, string>;
}

export function wordParts(parts: WordParts): ZipPart[] {
  const related = (['styles', 'footnotes', 'endnotes'] as const).filter((name) => parts[name] !== undefined);
  const around = (['header', 'footer'] as const).flatMap((type) =>
    (parts[`${type}s`] ?? []).map((content, at) => ({ type, name: `${type}${at + 1}.xml`, content })),
  );
  const files: ZipPart[] = [
    { name: '[Content_Types].xml', content: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
    { name: '_rels/.rels', content: relationships([['rId1', 'officeDocument', 'word/document.xml']]) },
    { name: 'word/document.xml', content: xml('document', `<w:body>${parts.body}<w:sectPr/></w:body>`) },
    {
      name: 'word/_rels/document.xml.rels',
      content: relationships(
        [
          ...related.map((name): [string, string, string] => [`part-${name}`, name, `${name}.xml`]),
          ...around.map(({ type, name }): [string, string, string] => [`part-${name}`, type, name]),
        ],
        parts.links,
      ),
    },
  ];
  for (const name of related) files.push({ name: `word/${name}.xml`, content: xml(name, parts[name] ?? '') });
  for (const { type, name, content } of around) {
    files.push({ name: `word/${name}`, content: xml(type === 'header' ? 'hdr' : 'ftr', content) });
  }
  if (parts.footnoteLinks) {
    files.push({ name: 'word/_rels/footnotes.xml.rels', content: relationships([], parts.footnoteLinks) });
  }
  return files;
}

export function wordFile(parts: WordParts | string): ArrayBuffer {
  return zip(wordParts(typeof parts === 'string' ? { body: parts } : parts));
}

export function xml(root: string, content: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:${root} ${NAMESPACES}>${content}</w:${root}>`;
}

function relationships(internal: [id: string, type: string, target: string][], links: Record<string, string> = {}): string {
  const inside = internal.map(([id, type, target]) => `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"/>`);
  const outside = Object.entries(links).map(
    ([id, target]) => `<Relationship Id="${id}" Type="${OFFICE}/hyperlink" Target="${target}" TargetMode="External"/>`,
  );
  return `<Relationships xmlns="${PACKAGE}">${inside.join('')}${outside.join('')}</Relationships>`;
}

/** A run of text, with optional run properties. */
export function run(text: string, properties = ''): string {
  return `<w:r>${properties && `<w:rPr>${properties}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
}

/** A paragraph of one run, or of the given content when it starts with a tag. */
export function paragraph(content: string, properties = ''): string {
  return `<w:p>${properties && `<w:pPr>${properties}</w:pPr>`}${content.startsWith('<') ? content : run(content)}</w:p>`;
}
