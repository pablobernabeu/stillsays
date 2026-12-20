/** Reads the two kinds of archive in which the corpora are published. */

import { gunzipSync, inflateRawSync } from 'node:zlib';

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;

/** The files of a zip archive, unpacked when they are asked for. */
export function readZip(bytes: Uint8Array): Map<string, () => Uint8Array> {
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== END_OF_DIRECTORY) end--;
  if (end < 0) throw new Error('this is not a zip archive');
  const files = new Map<string, () => Uint8Array>();
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    if (zip.readUInt32LE(at) !== DIRECTORY_ENTRY) throw new Error('the list of files in the zip archive is damaged');
    const packed = zip.readUInt16LE(at + 10) !== 0;
    const size = zip.readUInt32LE(at + 20);
    const [nameLength, extraLength, noteLength] = [28, 30, 32].map((offset) => zip.readUInt16LE(at + offset)) as [number, number, number];
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    files.set(name, () => {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const body = zip.subarray(start, start + size);
      return packed ? inflateRawSync(body) : body;
    });
    at += 46 + nameLength + extraLength + noteLength;
  }
  return files;
}

const TAR_BLOCK = 512;

/** The files of a compressed tar archive. */
export function readTarGz(bytes: Uint8Array): Map<string, () => Uint8Array> {
  const tar = gunzipSync(bytes);
  const files = new Map<string, () => Uint8Array>();
  const field = (start: number, length: number): string =>
    tar.toString('utf8', start, start + length).replace(/\0.*$/s, '').trim();
  for (let at = 0; at + TAR_BLOCK <= tar.length && tar[at] !== 0; ) {
    const size = Number.parseInt(field(at + 124, 12) || '0', 8);
    const start = at + TAR_BLOCK;
    const isFile = ['0', ''].includes(field(at + 156, 1));
    if (isFile) files.set(field(at, 100).replace(/^\.\//, ''), () => tar.subarray(start, start + size));
    at = start + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;
  }
  return files;
}
