import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cleanSentence, hasWords, longestPiece, splitLong } from '../../src/translate/sentences.ts';

describe('cleanSentence', () => {
  it('takes out markup and keeps comparison signs', () => {
    assert.equal(cleanSentence('<p class="a">Take <b>two</b><br/>now<!-- x --></p>'), 'Take two now');
    assert.equal(cleanSentence('if a < 5 and b > 3'), 'if a < 5 and b > 3');
  });

  it('shortens the lines that people write on in forms', () => {
    assert.equal(cleanSentence('Nombre: ________ Fecha: . . . . . .'), 'Nombre: … Fecha: …');
    assert.equal(cleanSentence('Espere... 10-12'), 'Espere... 10-12');
  });

  it('keeps the joiners that Persian and Hindi need', () => {
    assert.equal(cleanSentence('می\u200cخواهم\u200f'), 'می\u200cخواهم');
  });
});

describe('hasWords', () => {
  it('is false for what has nothing to translate', () => {
    for (const text of ['', '12,50 €', '---', '٠٨٠٠ ١٢٣', 'www.gov.uk', 'https://example.org/a?b=c', 'help@example.org']) {
      assert.equal(hasWords(text), false, text);
    }
    for (const text of ['sí', 'نہیں', 'Llame al 0800', 'www.gov.uk hoy']) assert.equal(hasWords(text), true, text);
  });
});

describe('splitLong', () => {
  const squeeze = (text: string): string => text.replace(/\s/g, '');

  it('leaves normal sentences whole', () => {
    assert.deepEqual(splitLong('You must reply within 14 days.'), ['You must reply within 14 days.']);
  });

  it('prefers the end of a clause, then a space', () => {
    assert.deepEqual(splitLong('one two three four, five six seven', 24), ['one two three four,', 'five six seven']);
    assert.deepEqual(splitLong('one two three four five six', 12), ['one two', 'three four', 'five six']);
  });

  it('loses nothing and stays within the limit, whatever the text', () => {
    const texts = [
      'Si no puede venir, llame al 0800 123 4567, de 9 a 17 h, o escriba; '.repeat(40),
      'ñ'.repeat(5000),
      '😀'.repeat(3000),
      'اگر آپ نہیں آ سکتے، تو ہمیں فون کریں، '.repeat(60),
      `${'a'.repeat(700)} ${'b'.repeat(10)}`,
      '请在预约时间前到达，'.repeat(100),
    ];
    for (const text of texts) {
      const pieces = splitLong(text);
      assert.ok(pieces.every((piece) => piece.length > 0 && piece.length <= longestPiece(text)));
      assert.ok(pieces.every((piece) => !/\p{Surrogate}/u.test(piece)));
      assert.equal(squeeze(pieces.join('')), squeeze(text));
    }
  });
});
