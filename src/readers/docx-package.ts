/** Finds the parts of a Word file that hold text, styles and link addresses. */

import { ReadError, type FoundFormat } from './errors.ts';
import { decodeXml, XmlReader, type Prefixes } from './xml.ts';
import { looksLikeZip, openArchive, type Archive } from './zip.ts';

const TRANSITIONAL = 'http://schemas.openxmlformats.org';
const STRICT = 'http://purl.oclc.org/ooxml';

/** Word writes the first form of each address and, on request, the second. */
export const PREFIXES: Prefixes = {
  [`${TRANSITIONAL}/wordprocessingml/2006/main`]: 'w',
  [`${STRICT}/wordprocessingml/main`]: 'w',
  [`${TRANSITIONAL}/officeDocument/2006/relationships`]: 'r',
  [`${STRICT}/officeDocument/relationships`]: 'r',
  [`${TRANSITIONAL}/officeDocument/2006/math`]: 'm',
  [`${STRICT}/officeDocument/math`]: 'm',
  [`${TRANSITIONAL}/markup-compatibility/2006`]: 'mc',
  [`${TRANSITIONAL}/drawingml/2006/picture`]: 'pic',
  [`${STRICT}/drawingml/picture`]: 'pic',
  [`${TRANSITIONAL}/drawingml/2006/chart`]: 'c',
  [`${STRICT}/drawingml/chart`]: 'c',
  [`${TRANSITIONAL}/drawingml/2006/diagram`]: 'dgm',
  [`${STRICT}/drawingml/diagram`]: 'dgm',
  [`${TRANSITIONAL}/package/2006/relationships`]: '',
  'urn:schemas-microsoft-com:vml': 'v',
};

interface Relationship {
  /** Last part of the type address: 'officeDocument', 'hyperlink', 'styles'. */
  type: string;
  target: string;
  external: boolean;
}

export interface Part {
  xml: string;
  /** External addresses by relationship id. */
  links: ReadonlyMap<string, string>;
}

export interface WordPackage {
  main: Part;
  /** The first part of a type that the main one refers to, such as 'styles'. */
  related(type: string): Promise<Part | undefined>;
  /** All parts of a type, such as the headers of each section. */
  allRelated(type: string): AsyncIterable<Part>;
}

export async function openWordPackage(bytes: Uint8Array): Promise<WordPackage> {
  if (!looksLikeZip(bytes)) throw refusal(bytes);
  const archive = openArchive(bytes);
  const mainPath = await findMainPart(archive);
  const relationships = await readRelationships(archive, mainPath);
  const main = await readPart(archive, mainPath);
  if (!main) throw new ReadError('not-a-docx', 'no document inside the zip file', zipFormat(archive));
  const pathsOf = (type: string): Set<string> =>
    new Set(
      [...relationships.values()]
        .filter((each) => each.type === type && !each.external)
        .map((each) => resolvePath(mainPath, each.target)),
    );
  return {
    main,
    async related(type) {
      const [path] = pathsOf(type);
      return path === undefined ? undefined : readPart(archive, path);
    },
    async *allRelated(type) {
      for (const path of pathsOf(type)) {
        const part = await readPart(archive, path);
        if (part) yield part;
      }
    },
  };
}

/** Some programs store the document under another name, so it is looked up. */
async function findMainPart(archive: Archive): Promise<string> {
  for (const { type, target } of (await readRelationships(archive, '')).values()) {
    if (type === 'officeDocument') return resolvePath('', target);
  }
  return 'word/document.xml';
}

async function readPart(archive: Archive, path: string): Promise<Part | undefined> {
  const bytes = await archive.read(path);
  if (!bytes) return undefined;
  const links = new Map<string, string>();
  for (const [id, { type, target }] of await readRelationships(archive, path)) {
    if (type === 'hyperlink') links.set(id, target);
  }
  return { xml: decodeXml(bytes), links };
}

/** The relationships of a part, or those of the whole package for ''. */
async function readRelationships(archive: Archive, part: string): Promise<Map<string, Relationship>> {
  const slash = part.lastIndexOf('/') + 1;
  const bytes = await archive.read(`${part.slice(0, slash)}_rels/${part.slice(slash)}.rels`);
  const found = new Map<string, Relationship>();
  if (!bytes) return found;
  const reader = new XmlReader(decodeXml(bytes), PREFIXES);
  reader.root();
  reader.children(({ name, attributes }) => {
    const id = attributes.get('Id');
    const target = attributes.get('Target');
    if (name !== 'Relationship' || id === undefined || target === undefined) return;
    const type = attributes.get('Type') ?? '';
    found.set(id, {
      type: type.slice(type.lastIndexOf('/') + 1),
      target,
      external: attributes.get('TargetMode') === 'External',
    });
  });
  return found;
}

function resolvePath(from: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const steps = from.split('/').slice(0, -1);
  for (const step of target.split('/')) {
    if (step === '..') steps.pop();
    else if (step !== '.') steps.push(step);
  }
  return steps.join('/');
}

const STARTS: readonly [FoundFormat, readonly number[]][] = [
  ['pdf', [0x25, 0x50, 0x44, 0x46]],
  ['rtf', [0x7b, 0x5c, 0x72, 0x74, 0x66]],
  ['image', [0x89, 0x50, 0x4e, 0x47]],
  ['image', [0xff, 0xd8, 0xff]],
  ['image', [0x47, 0x49, 0x46, 0x38]],
];

/** Names the formats that people are likely to pick in place of a Word file. */
export function recogniseFormat(bytes: Uint8Array): FoundFormat | undefined {
  if (isOldOffice(bytes)) return 'old-word';
  return STARTS.find(([, start]) => start.every((byte, at) => bytes[at] === byte))?.[0];
}

function refusal(bytes: Uint8Array): ReadError {
  if (bytes.length === 0) return new ReadError('empty', 'the file has no content');
  if (isOldOffice(bytes) && isProtected(bytes)) return new ReadError('encrypted', 'protected by a password');
  return new ReadError('not-a-docx', undefined, recogniseFormat(bytes) ?? 'other');
}

function zipFormat(archive: Archive): FoundFormat {
  if (archive.has('xl/workbook.xml')) return 'spreadsheet';
  if (archive.has('ppt/presentation.xml')) return 'presentation';
  if (archive.has('content.xml')) return 'open-document';
  return 'other';
}

/** The container of Word 97 to 2003, also used to wrap protected new files. */
function isOldOffice(bytes: Uint8Array): boolean {
  return [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((byte, at) => bytes[at] === byte);
}

/** A protected .docx is one stream of that name inside the old container. */
function isProtected(bytes: Uint8Array): boolean {
  return new TextDecoder('utf-16le').decode(bytes).includes('EncryptedPackage');
}
