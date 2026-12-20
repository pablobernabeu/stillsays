/**
 * The part of the zip format that Word files use. Sizes and offsets come from
 * the central directory, and nothing in the file is trusted: every offset is
 * checked and unpacking stops at a limit, whatever size the file declares.
 */

import { ReadError } from './errors.ts';
import { MAX_ENTRIES, MAX_UNPACKED_BYTES } from './limits.ts';

const END_RECORD = 0x06054b50;
const CENTRAL_HEADER = 0x02014b50;
const LOCAL_HEADER = 0x04034b50;
const END_RECORD_SIZE = 22;
const CENTRAL_HEADER_SIZE = 46;
const LOCAL_HEADER_SIZE = 30;
const LONGEST_COMMENT = 0xffff;

const STORED = 0;
const DEFLATED = 8;

interface Entry {
  name: string;
  encrypted: boolean;
  method: number;
  crc: number;
  packedSize: number;
  headerOffset: number;
}

export interface Archive {
  has(name: string): boolean;
  /** The unpacked part, or undefined when the archive has none of that name. */
  read(name: string): Promise<Uint8Array | undefined>;
}

export function looksLikeZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5);
}

export function openArchive(bytes: Uint8Array): Archive {
  const entries = readDirectory(bytes);
  let remaining = MAX_UNPACKED_BYTES;
  return {
    has: (name) => entries.has(partKey(name)),
    async read(name) {
      const entry = entries.get(partKey(name));
      if (!entry) return undefined;
      const part = await unpack(bytes, entry, remaining);
      remaining -= part.length;
      return part;
    },
  };
}

/** Part names ignore case, and some programs write backslashes. */
function partKey(name: string): string {
  return name.replaceAll('\\', '/').replace(/^\/+/, '').toLowerCase();
}

function readDirectory(bytes: Uint8Array): Map<string, Entry> {
  const view = viewOf(bytes);
  const end = findEndRecord(view);
  const count = view.getUint16(end + 10, true);
  if (count > MAX_ENTRIES) throw new ReadError('too-large', `${count} parts`);
  const names = new TextDecoder();
  const entries = new Map<string, Entry>();
  let at = view.getUint32(end + 16, true);
  for (let index = 0; index < count; index++) {
    if (at + CENTRAL_HEADER_SIZE > end || view.getUint32(at, true) !== CENTRAL_HEADER) {
      throw new ReadError('damaged', 'broken zip directory');
    }
    const nameLength = view.getUint16(at + 28, true);
    const nameStart = at + CENTRAL_HEADER_SIZE;
    const name = partKey(names.decode(bytes.subarray(nameStart, nameStart + nameLength)));
    // Two parts of one name would let two programs read two different texts.
    if (entries.has(name)) throw new ReadError('damaged', 'duplicate zip entry');
    entries.set(name, {
      name,
      encrypted: (view.getUint16(at + 8, true) & 1) === 1,
      method: view.getUint16(at + 10, true),
      crc: view.getUint32(at + 16, true),
      packedSize: view.getUint32(at + 20, true),
      headerOffset: view.getUint32(at + 42, true),
    });
    at = nameStart + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

function findEndRecord(view: DataView): number {
  const last = view.byteLength - END_RECORD_SIZE;
  const first = Math.max(0, last - LONGEST_COMMENT);
  for (let at = last; at >= first; at--) {
    if (view.getUint32(at, true) === END_RECORD) return at;
  }
  throw new ReadError('damaged', 'no zip directory, so the file may be cut short');
}

async function unpack(bytes: Uint8Array, entry: Entry, limit: number): Promise<Uint8Array> {
  if (entry.encrypted) throw new ReadError('encrypted', entry.name);
  const view = viewOf(bytes);
  const header = entry.headerOffset;
  if (header + LOCAL_HEADER_SIZE > bytes.length || view.getUint32(header, true) !== LOCAL_HEADER) {
    throw new ReadError('damaged', `no data for ${entry.name}`);
  }
  // The local header may carry other extra fields than the directory does.
  const start =
    header + LOCAL_HEADER_SIZE + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
  const end = start + entry.packedSize;
  if (end > bytes.length) throw new ReadError('damaged', `${entry.name} is cut short`);
  const packed = bytes.subarray(start, end);

  let part: Uint8Array;
  if (entry.method === STORED) {
    if (packed.length > limit) throw new ReadError('too-large', entry.name);
    part = packed;
  } else if (entry.method === DEFLATED) {
    part = await inflate(packed, limit, entry.name);
  } else {
    throw new ReadError('damaged', `unknown compression method ${entry.method}`);
  }
  if (crc32(part) !== entry.crc) throw new ReadError('damaged', `${entry.name} fails its checksum`);
  return part;
}

async function inflate(packed: Uint8Array, limit: number, name: string): Promise<Uint8Array> {
  // Built outside the `try`, so that a browser without it is not reported as
  // a damaged file.
  const inflater = new DecompressionStream('deflate-raw');
  const reader = new Blob([packed as Uint8Array<ArrayBuffer>]).stream().pipeThrough(inflater).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch {
      throw new ReadError('damaged', `${name} does not unpack`);
    }
    if (chunk.done) break;
    size += chunk.value.length;
    if (size > limit) {
      await reader.cancel().catch(() => undefined);
      throw new ReadError('too-large', `${name} unpacks to more than the limit`);
    }
    chunks.push(chunk.value);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    whole.set(chunk, at);
    at += chunk.length;
  }
  return whole;
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let at = 0; at < bytes.length; at++) {
    crc = (crc >>> 8) ^ (CRC_TABLE[(crc ^ (bytes[at] as number)) & 0xff] as number);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
