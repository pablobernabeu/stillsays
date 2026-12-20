import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { digitValue, fold, normalise, sourceSpan, textDirection, wordPattern } from '../../src/engine/text.ts';

/** The source characters behind the first match of a word in the normalised text. */
function behind(source: string, lang: string, word: string): string {
  const mapped = normalise(source, lang);
  const at = mapped.text.indexOf(word);
  assert.notEqual(at, -1, `'${word}' is not in '${mapped.text}'`);
  const { start, end } = sourceSpan(mapped, at, at + word.length);
  return source.slice(start, end);
}

describe('digits of other scripts', () => {
  it('reads every decimal digit that Unicode knows', () => {
    for (const ten of ['0123456789', '٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९', '০১২৩৪৫৬৭৮৯', '੦੧੨੩੪੫੬੭੮੯', '௦௧௨௩௪௫௬௭௮௯', '๐๑๒๓๔๕๖๗๘๙', '０１２３４５６７８９']) {
      assert.deepEqual([...ten].map(digitValue), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], ten);
    }
  });

  it('reads digits beyond the basic plane', () => {
    assert.equal(digitValue('𝟗'), 9);
    assert.equal(behind('Room 𝟏𝟐 today', 'en', '12'), '𝟏𝟐');
  });

  it('takes nothing else for a digit', () => {
    for (const other of ['a', '½', '²', '一', ' ']) assert.equal(digitValue(other), -1, other);
  });
});

describe('positions in the text as written', () => {
  it('skips soft hyphens and direction marks', () => {
    assert.equal(normalise('co­operate ‏12‎', 'en').text, 'cooperate 12');
    assert.equal(behind('‏١٢‎', 'ar', '12'), '١٢');
    assert.equal(behind('a co­operate b', 'en', 'cooperate'), 'co­operate');
  });

  it('follows letters written with separate accents', () => {
    const decomposed = 'Man\u0303ana a\u0301rbol 12';
    assert.equal(behind(decomposed, 'es', '\u00e1rbol'), 'a\u0301rbol');
    assert.equal(behind(decomposed, 'es', '12'), '12');
  });

  it('ignores Arabic vowels and the tatweel but reports them', () => {
    assert.equal(behind('لَا تَأْكُلْ', 'ar', 'لا'), 'لَا');
    assert.equal(normalise('مـوعـد', 'ar').text, 'موعد');
  });

  it('reads nukta letters alike, however they were typed', () => {
    const [single, double] = ['क़', 'क़'];
    assert.equal(normalise(single, 'hi').text, normalise(double, 'hi').text);
    assert.equal(normalise('মিলিয়ন', 'bn').text, normalise('মিলিয়ন', 'bn').text);
  });

  it('keeps the positions after a letter outside the basic plane', () => {
    assert.equal(behind('👩‍⚕️ 5 pills', 'en', '5'), '5');
  });

  it('reads old and new Romanian letters alike, but keeps the Turkish ones', () => {
    assert.equal(normalise('ţară ştie', 'ro').text, 'țară știe');
    assert.equal(normalise('beş', 'tr').text, 'beş');
  });

  it('handles an empty text and an empty stretch', () => {
    assert.equal(normalise('', 'en').text, '');
    assert.deepEqual(sourceSpan(normalise('abc', 'en'), 2, 2), { start: 3, end: 3 });
  });
});

describe('word patterns', () => {
  const matches = (list: string, text: string): boolean => new RegExp(`^(?:${wordPattern(list, 'en')})$`, 'iu').test(text);

  it('lets a space stand for a hyphen and a star for further letters', () => {
    assert.ok(matches('per cent', 'per-cent'));
    assert.ok(matches('lack*', 'lacking'));
    assert.ok(!matches('lack', 'lacking'));
  });

  it('matches one word or a few words in between', () => {
    assert.ok(matches('if _ not', 'if it not'));
    assert.ok(!matches('if _ not', 'if it does not'));
    assert.ok(matches('if ~ not', 'if it does not'));
  });

  it('treats other signs as plain characters', () => {
    assert.ok(matches('e.g', 'e.g'));
    assert.ok(!matches('e.g', 'eeg'));
  });
});

it('folds case and accents', () => {
  assert.equal(fold('ÉCOLE Łódź'), 'ecole łodz');
});

it('knows which languages run from right to left', () => {
  for (const lang of ['ar', 'ur', 'fa', 'ps', 'ckb', 'he', 'ar-EG', 'UR']) assert.equal(textDirection(lang), 'rtl', lang);
  for (const lang of ['en', 'hi', 'pa', 'tr', 'ku', 'so', '']) assert.equal(textDirection(lang), 'ltr', lang);
});
