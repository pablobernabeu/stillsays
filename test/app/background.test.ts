import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { compareSources, MOST_SENTENCES, read, troubleFrom } from '../../src/app/background-work.ts';
import { paragraph, wordFile } from '../readers/word-file.ts';

const LETTER = 'Please call 01632 960 147 before 5 May. The office is closed on Monday. Bring a letter with your name and your address.';
const POLISH = 'Prosimy o telefon przed 5 maja. Biuro jest nieczynne w poniedziałki. Proszę przynieść list z nazwiskiem i adresem, który jest aktualny.';

const textFile = (text: string | Uint8Array<ArrayBuffer>, name = 'letter.txt'): File => new File([text], name);

const troubleOf = async (work: () => unknown): Promise<unknown> => {
  try {
    await work();
  } catch (error) {
    return troubleFrom(error);
  }
  return assert.fail('nothing was refused');
};

describe('reading a file', () => {
  test('gives its text and a guess at its language', async () => {
    const { input, guess } = await read({ file: textFile(POLISH) });
    assert.deepEqual([guess, input.lang, input.blocks.length], ['pl', 'pl', 1]);
  });

  test('takes a short letter in Spanish for Spanish', async () => {
    const letter = 'La reunión de padres de la clase de tercero es el jueves 4 de marzo a las 17:00 en la sala de música de la escuela.';
    const { input, guess } = await read({ file: textFile(letter) });
    assert.deepEqual([guess, input.lang], ['es', 'es']);
  });

  test('reads an old text file again once its letters show the language', async () => {
    // 'ę', 'ś', 'ć' and others in Windows-1250, which another table would turn into other letters.
    const codes: Record<string, number> = { ę: 0xea, ó: 0xf3, ś: 0x9c, ć: 0xe6, ł: 0xb3, ż: 0xbf };
    const old = Uint8Array.from(POLISH, (letter) => codes[letter] ?? letter.charCodeAt(0));
    const { input, guess } = await read({ file: textFile(old) });
    assert.equal(guess, 'pl');
    assert.equal(input.blocks[0]?.text, POLISH);
  });

  test('keeps to the language that the user chose, and still says what the text looks like', async () => {
    const { input, guess } = await read({ file: textFile(POLISH), lang: 'uk' });
    assert.deepEqual([guess, input.lang], ['pl', 'uk']);
  });

  test('refuses a small file that holds far too much text', async () => {
    const long = await wordFile({ body: paragraph('a'.repeat(2_100_000)) });
    const many = await wordFile({ body: paragraph('a').repeat(50_001) });
    for (const bytes of [long, many]) {
      assert.deepEqual(await troubleOf(() => read({ file: new File([bytes], 'x.docx') })), { kind: 'too-much-text' });
    }
  });

  test('tells a file that cannot be read from one that cannot be opened and from a fault of the page', async () => {
    assert.deepEqual(await troubleOf(() => read({ file: textFile('%PDF-1.7 x', 'x.pdf') })), { kind: 'unreadable', code: 'not-a-docx', found: 'pdf' });
    assert.deepEqual(troubleFrom(new DOMException('in use', 'NotReadableError')), { kind: 'locked' });
    assert.deepEqual(troubleFrom(new DOMException('gone', 'NotFoundError')), { kind: 'locked' });
    assert.deepEqual(troubleFrom(new TypeError('x is undefined')), { kind: 'fault', detail: 'TypeError: x is undefined' });
  });
});

describe('comparing', () => {
  const options = { mode: 'rewrite' } as const;

  test('takes typed text and files alike', async () => {
    const { input } = await read({ file: textFile(LETTER) });
    const { comparison } = compareSources({ original: { input }, other: { text: LETTER.replace('147', '174'), lang: 'en' }, options });
    assert.equal(comparison.findings.length, 1);
  });

  test('names the side that holds no words', async () => {
    const other = { text: ' \u200b ', lang: 'en' };
    const trouble = await troubleOf(() => compareSources({ original: { text: LETTER, lang: 'en' }, other, options }));
    assert.deepEqual(trouble, { kind: 'no-words', side: 'other' });
  });

  test('refuses what would take minutes, before it begins', async () => {
    const list = { text: 'One more line.\n\n'.repeat(MOST_SENTENCES + 1), lang: 'en' };
    const start = performance.now();
    const trouble = await troubleOf(() => compareSources({ original: list, other: list, options }));
    assert.deepEqual(trouble, { kind: 'too-long', sentences: MOST_SENTENCES + 1, limit: MOST_SENTENCES });
    assert.ok(performance.now() - start < 2000);
  });
});
