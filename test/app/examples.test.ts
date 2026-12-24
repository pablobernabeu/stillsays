import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { compare } from '../../src/engine/index.ts';
import { EXAMPLES } from '../../src/app/examples.ts';
import { likelyLanguage } from '../../src/app/guess.ts';
import { readText } from '../../src/readers/index.ts';

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';

describe('the examples', () => {
  for (const { id, mode, original, other, planted } of EXAMPLES) {
    const comparison = compare(readText(original.text, original.lang), readText(other.text, other.lang), { mode });
    const passages = (pair: number): string =>
      comparison.pairs[pair]!.original.map((segment) => comparison.original[segment]!.text).join(' ');

    test(`${id}: each planted error is found where it was planted`, () => {
      for (const { check, near, later } of planted) {
        if (later) continue;
        const found = comparison.findings.filter((finding) => finding.check === check && passages(finding.pair).includes(near));
        assert.ok(found.some(({ strength }) => strength === 'strong'), near);
      }
    });

    test(`${id}: nothing else is a main finding`, () => {
      const strong = comparison.findings.filter(({ strength }) => strength === 'strong');
      assert.ok(strong.length <= planted.length, JSON.stringify(strong));
    });

    test(`${id}: the language is guessed`, () => {
      assert.equal(likelyLanguage(original.text), original.lang);
      assert.equal(likelyLanguage(other.text), other.lang);
    });

    test(`${id}: days of the week fit their dates`, () => {
      const dated = new RegExp(`(\\w+day) (\\d{1,2}) (${MONTHS})(?: (\\d{4}))?`, 'g');
      for (const [whole, day, date, month, year = '2027'] of original.text.matchAll(dated)) {
        const actual = new Date(`${date} ${month} ${year} 12:00 UTC`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
        assert.equal(day, actual, whole);
      }
    });

    test(`${id}: telephone numbers and addresses belong to nobody`, () => {
      for (const { text } of [original, other]) {
        for (const [number] of text.matchAll(/0\d{4} \d{3} \d{3}/g)) assert.match(number, /^01632 960 \d{3}$/);
        for (const [address] of text.matchAll(/\S+@\S+[^\s.]/g)) assert.match(address, /@example\.org$/);
      }
    });
  }

  test('the opening example of the first page is what the checks find', () => {
    const page = readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
    const lines = [...page.matchAll(/<p class="opening-text" lang="(\w+)">(.*?)<\/p>/g)].map(([, lang = '', html = '']) => ({
      lang,
      text: html.replace(/<[^>]+>/g, '').replaceAll('&nbsp;', ' '),
    }));
    const [english, spanish] = lines;
    const { findings } = compare(readText(english!.text, 'en'), readText(spanish!.text, 'es'), { mode: 'translation' });
    assert.deepEqual(findings.map(({ check, strength, originalValue }) => [check, strength, originalValue]), [['negation', 'strong', 'not']]);
  });
});
