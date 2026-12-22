import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectEncoding } from '../../src/readers/encoding.ts';
import { ReadError, readFile } from '../../src/readers/index.ts';
import { paragraph, wordFile } from './word-file.ts';

/** Writes text in an old code page by inverting the decoder. */
function encode(text: string, encoding: string): Uint8Array {
  const decoder = new TextDecoder(encoding);
  const codes = new Map<string, number>();
  for (let byte = 255; byte >= 0; byte--) codes.set(decoder.decode(Uint8Array.of(byte)), byte);
  return Uint8Array.from(text, (character) => {
    const code = codes.get(character);
    assert.ok(code !== undefined, `${character} is not in ${encoding}`);
    return code;
  });
}

function utf16(text: string, bigEndian = false): Uint8Array {
  const bytes = new Uint8Array(Buffer.from(text, 'utf16le'));
  return bigEndian ? new Uint8Array(Buffer.from(bytes).swap16()) : bytes;
}

const POLISH = 'Proszę przyjść 12 maja o godzinie 9:30. Wizyta jest bezpłatna, a źródło wody znajduje się obok.';
const FRENCH = 'Vous n’êtes pas obligé de répondre. L’été, le bureau est fermé. Coût : 25 €.';
const ARABIC = 'يرجى الحضور في الموعد المحدد وإحضار جواز السفر. اتصل بالرقم 0800.';
const URDU = 'براہ کرم وقت پر آئیں اور پاسپورٹ ساتھ لائیں۔';
const RUSSIAN = 'Пожалуйста, приходите вовремя и возьмите с собой паспорт.';

/**
 * Writes text in Windows-1252 from the code page's own table, without the decoder under test: the
 * letters it adds to Latin-1 at 0x80 to 0x9F, and Latin-1 for the rest.
 */
const WINDOWS_1252_EXTRA: Readonly<Record<string, number>> = { '€': 0x80, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '–': 0x96 };
function windows1252(text: string): Uint8Array {
  return Uint8Array.from(text, (character) => {
    const code = WINDOWS_1252_EXTRA[character] ?? character.charCodeAt(0);
    assert.ok(code < 0x80 || code > 0x9f || character in WINDOWS_1252_EXTRA, `${character} is not in the table`);
    assert.ok(code <= 0xff, `${character} is not in Windows-1252`);
    return code;
  });
}

describe('encodings', () => {
  // Each case makes its bytes inside its own test, so that a fault in making them fails that test.
  // Thrown while the suite was being built, it failed the suite, which Node 22.18.0 did not count.
  const cases: [name: string, bytes: () => Uint8Array, lang: string, expected: string][] = [
    ['plain ASCII', () => encode('Bring 2 letters', 'windows-1252'), 'en', 'utf-8'],
    ['UTF-8', () => new TextEncoder().encode(POLISH), 'en', 'utf-8'],
    ['UTF-8 with a mark', () => new TextEncoder().encode('\ufeffabc'), 'en', 'utf-8'],
    ['UTF-8 with one broken letter', () => Uint8Array.of(0xc5, ...new TextEncoder().encode(POLISH)), 'pl', 'utf-8'],
    ['UTF-16 with a mark', () => utf16(`\ufeff${ARABIC}`), 'ar', 'utf-16le'],
    ['UTF-16 big-endian with a mark', () => utf16(`\ufeff${ARABIC}`, true), 'ar', 'utf-16be'],
    ['UTF-16 without a mark', () => utf16(FRENCH), 'fr', 'utf-16le'],
    ['UTF-16 without a mark in Arabic', () => utf16(ARABIC), 'ar', 'utf-16le'],
    ['UTF-16 big-endian without a mark in Urdu', () => utf16(URDU, true), 'ur', 'utf-16be'],
    ['Western', () => encode(FRENCH, 'windows-1252'), 'fr', 'windows-1252'],
    ['Western written from the table', () => windows1252(FRENCH), 'fr', 'windows-1252'],
    ['Central European', () => encode(POLISH, 'windows-1250'), 'pl', 'windows-1250'],
    ['Central European with the wrong language', () => encode(POLISH, 'windows-1250'), 'en', 'windows-1250'],
    ['Arabic', () => encode(ARABIC, 'windows-1256'), 'ar', 'windows-1256'],
    ['Arabic with the wrong language', () => encode(ARABIC, 'windows-1256'), 'en', 'windows-1256'],
    ['Cyrillic', () => encode(RUSSIAN, 'windows-1251'), 'ru', 'windows-1251'],
    ['English marked as Arabic', () => encode('Café: £5 – “free”', 'windows-1252'), 'ar', 'windows-1252'],
    ['Western with pounds marked as Polish', () => encode('Koszt £50 – “gratis”', 'windows-1252'), 'pl', 'windows-1252'],
  ];
  for (const [name, bytes, lang, expected] of cases) {
    it(`recognises ${name}`, () => assert.equal(detectEncoding(bytes(), lang), expected));
  }

  it('decodes what it recognised', async () => {
    const file = { name: 'letter.txt', bytes: new Uint8Array(encode(POLISH, 'windows-1250')).buffer };
    assert.equal((await readFile(file, 'pl')).blocks[0]?.text, POLISH);
  });

  // Node 22.13.0 to 22.22.0, 24.0.0 to 24.13.0 and Node 25 before 25.4.0 decode these bytes as Latin-1
  // control characters (https://github.com/nodejs/node/issues/60888). Browsers decode them correctly.
  it('decodes the letters that Windows-1252 adds to Latin-1, such as curly apostrophes and the euro sign', async () => {
    const file = { name: 'letter.txt', bytes: new Uint8Array(windows1252(FRENCH)).buffer };
    assert.equal((await readFile(file, 'fr')).blocks[0]?.text, FRENCH);
  });
});

describe('readFile', () => {
  it('goes by the content, not by the name', async () => {
    const word = wordFile(paragraph('From Word'));
    for (const name of ['letter.docx', 'letter.txt', 'letter']) {
      assert.equal((await readFile({ name, bytes: word }, 'en')).blocks[0]?.text, 'From Word');
    }
  });

  it('accepts the File of a browser', async () => {
    const result = await readFile(new File(['# Costs\n\nFree'], 'note.md'), 'en');
    assert.deepEqual(result, {
      lang: 'en',
      blocks: [
        { kind: 'heading', text: 'Costs' },
        { kind: 'paragraph', text: 'Free' },
      ],
    });
  });

  it('refuses what it cannot read, with a code', async () => {
    const refuses = async (name: string, content: Uint8Array, code: string, found?: string): Promise<void> => {
      await assert.rejects(readFile({ name, bytes: new Uint8Array(content).buffer }, 'en'), (error) => {
        assert.ok(error instanceof ReadError);
        assert.deepEqual([error.code, error.found], [code, found]);
        return true;
      });
    };
    const ascii = (text: string) => new TextEncoder().encode(text);
    await refuses('scan.pdf', ascii('%PDF-1.7'), 'not-a-docx', 'pdf');
    await refuses('scan.txt', ascii('%PDF-1.7'), 'not-a-docx', 'pdf');
    await refuses('letter.docx', ascii('just text'), 'not-a-docx', 'other');
    await refuses('page.html', ascii('<p>Hello</p>'), 'not-a-docx', 'other');
    await refuses('empty.txt', ascii(''), 'empty');
    await refuses('blank.txt', ascii(' \n '), 'empty');
    await refuses('noise.txt', Uint8Array.from({ length: 400 }, (_, at) => (at * 89) % 256), 'damaged');
    await refuses('huge.txt', new Uint8Array(21 * 1024 * 1024), 'too-large');
  });
});
