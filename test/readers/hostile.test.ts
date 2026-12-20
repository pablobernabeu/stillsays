import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_FILE_BYTES,
  ReadError,
  readDocx,
  readText,
  type FoundFormat,
  type ReadErrorCode,
} from '../../src/readers/index.ts';
import { MAX_CHARACTERS, MAX_ENTRIES } from '../../src/readers/limits.ts';
import { XmlReader } from '../../src/readers/xml.ts';
import { paragraph, run, wordFile, wordParts, xml, zip, type ZipPart } from './word-file.ts';

async function refuses(bytes: ArrayBuffer, code: ReadErrorCode, found?: FoundFormat): Promise<void> {
  await assert.rejects(readDocx(bytes, 'en'), (error) => {
    assert.ok(error instanceof ReadError, String(error));
    assert.deepEqual([error.code, error.found], [code, found], error.message);
    return true;
  });
}

function bytesOf(...values: (number | string)[]): ArrayBuffer {
  const pieces = values.map((value) => (typeof value === 'string' ? Buffer.from(value, 'utf16le') : Buffer.from([value])));
  return new Uint8Array(Buffer.concat(pieces)).buffer;
}

/** A Word file whose main part is replaced or altered. */
function withMain(change: Partial<ZipPart>): ArrayBuffer {
  return zip(
    wordParts({ body: paragraph('Text') }).map((part) => (part.name === 'word/document.xml' ? { ...part, ...change } : part)),
  );
}

const OLD_OFFICE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

describe('files that are not Word files', () => {
  it('names what the file looks like', async () => {
    await refuses(bytesOf(0x25, 0x50, 0x44, 0x46, 0x2d), 'not-a-docx', 'pdf');
    await refuses(bytesOf(0x7b, 0x5c, 0x72, 0x74, 0x66, 0x31), 'not-a-docx', 'rtf');
    await refuses(bytesOf(0xff, 0xd8, 0xff, 0xe0), 'not-a-docx', 'image');
    await refuses(bytesOf(...OLD_OFFICE, 'WordDocument'), 'not-a-docx', 'old-word');
    await refuses(bytesOf(0x68, 0x69), 'not-a-docx', 'other');
    await refuses(zip([{ name: 'xl/workbook.xml', content: '<a/>' }]), 'not-a-docx', 'spreadsheet');
    await refuses(zip([{ name: 'content.xml', content: '<a/>' }]), 'not-a-docx', 'open-document');
    await refuses(withMain({ content: '<html/>' }), 'not-a-docx', 'other');
  });

  it('recognises a protected file', async () => {
    await refuses(bytesOf(...OLD_OFFICE, 'EncryptedPackage'), 'encrypted');
    await refuses(withMain({ flags: 1 }), 'encrypted');
  });

  it('says when there is nothing to read', async () => {
    await refuses(new ArrayBuffer(0), 'empty');
    await refuses(wordFile('<w:p/>'), 'empty');
  });
});

describe('damaged files', () => {
  it('refuses a file cut short at any point', async () => {
    const whole = wordFile({ body: paragraph('Text '.repeat(50)), styles: '', links: { a: 'https://example.org' } });
    for (let size = 4; size < whole.byteLength; size += 13) await refuses(whole.slice(0, size), 'damaged');
  });

  it('never fails in an unplanned way when single bytes change', async () => {
    const whole = new Uint8Array(wordFile({ body: paragraph('Text') + paragraph('More'), styles: '' }));
    for (let at = 0; at < whole.length; at++) {
      const copy = whole.slice();
      copy[at] = (copy[at] ?? 0) ^ 0xff;
      try {
        const { blocks } = await readDocx(copy.buffer, 'en');
        assert.deepEqual(blocks.map((block) => block.text), ['Text', 'More'], `byte ${at}`);
      } catch (error) {
        assert.ok(error instanceof ReadError, `byte ${at}: ${error}`);
      }
    }
  });

  it('checks the checksum and the compression method', async () => {
    await refuses(withMain({ crc: 1 }), 'damaged');
    await refuses(withMain({ method: 12 }), 'damaged');
    await refuses(withMain({ content: new Uint8Array([0x3c, 0xff, 0xfe, 0x3e]) }), 'damaged');
  });

  it('refuses two parts of one name', async () => {
    const parts = wordParts({ body: paragraph('One') });
    await refuses(zip([...parts, { name: 'Word/Document.xml', content: xml('document', '') }]), 'damaged');
  });
});

describe('hostile files', () => {
  it('refuses files over the limit', async () => {
    await refuses(new ArrayBuffer(MAX_FILE_BYTES + 1), 'too-large');
  });

  it('stops unpacking a zip bomb, whatever size it declares', async () => {
    const bomb = new Uint8Array(60 * 1024 * 1024).fill(0x20);
    const file = withMain({ content: bomb, claimedSize: 10 });
    assert.ok(file.byteLength < 100_000);
    await refuses(file, 'too-large');
  });

  it('refuses entities that expand without end and other declarations', async () => {
    const declared = `<!DOCTYPE w [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;">]>`;
    await refuses(withMain({ content: xml('document', '<w:body/>').replace('<w:document', `${declared}<w:document`) }), 'damaged');
    await refuses(wordFile(paragraph('&b;')), 'damaged');
  });

  it('survives nesting far beyond that of real documents', async () => {
    const depth = 20_000;
    await refuses(wordFile('<w:sdt>'.repeat(depth) + '</w:sdt>'.repeat(depth)), 'damaged');
  });

  it('treats markup inside the text as text', async () => {
    const { blocks } = await readDocx(wordFile(paragraph('&lt;script&gt;alert(1)&lt;/script&gt; &amp;lt;')), 'en');
    assert.equal(blocks[0]?.text, '<script>alert(1)</script> &lt;');
  });

  it('refuses small files that hold far more than a book', async () => {
    await refuses(wordFile(paragraph('word '.repeat(MAX_CHARACTERS / 4))), 'too-large');
    await refuses(wordFile(paragraph('a').repeat(120_000)), 'too-large');
    await refuses(wordFile(`<w:p>${'<w:r/>'.repeat(2_100_000)}</w:p>`), 'too-large');
    const spare = Array.from({ length: MAX_ENTRIES }, (_, at) => ({ name: `x/${at}`, content: '', stored: true }));
    await refuses(zip([...wordParts({ body: paragraph('Text') }), ...spare]), 'too-large');
    assert.throws(() => readText('a'.repeat(MAX_CHARACTERS + 1), 'en'), { code: 'too-large' });
  });

  it('refuses fields that open again and again', async () => {
    const field = '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r></w:p>';
    await refuses(wordFile(field.repeat(50_000)), 'damaged');
  });

  // The time limits are ten times what a laptop needs. Each of these took from
  // twenty seconds to hours while the work grew with the square of the length.
  const link = `<w:hyperlink r:id="a">${run('here it is ')}</w:hyperlink>${run('and more ')}`;
  const styles = Array.from(
    { length: 20_000 },
    (_, at) => `<w:style w:type="paragraph" w:styleId="s${at}"><w:basedOn w:val="s${at + 1}"/></w:style>`,
  ).join('');
  const prefixes = Array.from({ length: 30_000 }, (_, at) => `xmlns:a${at}="u${at}"`).join(' ');
  const awkward: Record<string, () => ArrayBuffer> = {
    'a long document': () => wordFile(paragraph('Bring your passport and letters.').repeat(60_000)),
    'one paragraph of many links': () => wordFile({ body: `<w:p>${link.repeat(30_000)}</w:p>`, links: { a: 'https://example.org' } }),
    'a link of nothing but brackets': () =>
      wordFile({
        body: `<w:p><w:hyperlink r:id="a">${run(`${')'.repeat(200_000)}x`)}</w:hyperlink></w:p>`,
        links: { a: 'https://example.org' },
      }),
    'a chain of styles': () => wordFile({ body: paragraph('Text', '<w:pStyle w:val="s0"/>').repeat(5_000), styles }),
    'thousands of prefixes': () => wordFile(`<w:p ${prefixes}>${run('Text')}</w:p>`),
  };
  for (const [what, make] of Object.entries(awkward)) {
    it(`reads ${what} without delay`, async () => {
      const file = make();
      const started = performance.now();
      assert.ok((await readDocx(file, 'en')).blocks.length > 0);
      assert.ok(performance.now() - started < 10_000);
    });
  }
});

describe('the XML parser', () => {
  const parse = (source: string): void => {
    const reader = new XmlReader(source, {});
    const walk = (): void => reader.children(walk);
    reader.root();
    walk();
  };

  it('accepts what is well formed', () => {
    parse(`<?xml version="1.0"?><!-- c --><a b = "1" c='"'><![CDATA[<x>&]]><d/>&#65;&#x1F600;&apos;</a >\n<!-- end -->`);
  });

  const broken: Record<string, string> = {
    'a missing end': '<a><b></b>',
    'crossed tags': '<a><b></a></b>',
    'an attribute without quotes': '<a b=1/>',
    'a repeated attribute': '<a b="1" b="2"/>',
    'no space between attributes': '<a b="1"c="2"/>',
    'a bare ampersand': '<a>fish & chips</a>',
    'an unknown entity': '<a>&nbsp;</a>',
    'a forbidden character': '<a>&#0;</a>',
    'half a character': '<a>&#xD800;</a>',
    'an open angle bracket in an attribute': '<a b="<"/>',
    'an undeclared prefix': '<x:a/>',
    'an open comment': '<a><!-- </a>',
    'nothing at all': '',
  };
  for (const [what, source] of Object.entries(broken)) {
    it(`refuses ${what}`, () => assert.throws(() => parse(source), ReadError));
  }
});
