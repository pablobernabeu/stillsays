import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lexiconLanguages } from '../../src/engine/index.ts';
import { baseLanguage, lexiconFor } from '../../src/engine/lexicon/index.ts';
import { normalise } from '../../src/engine/text.ts';
import { values } from './help.ts';

const languages = lexiconLanguages();
const words = (list: string | undefined): string[] => (list ?? '').split('|').filter((word) => word !== '');

it('says what each language has', () => {
  const having = (part: 'negation' | 'months' | 'numberWords' | 'obligation'): string =>
    languages.filter((entry) => entry[part]).map((entry) => entry.lang).sort().join(' ');
  assert.equal(having('negation'), 'ar bn en es fr hi it pl pt ro uk ur');
  assert.equal(having('months'), 'ar bn en es fr hi it pa pl pt ro so tr uk ur');
  assert.equal(having('obligation'), 'en');
  assert.equal(having('numberWords'), 'ar bn en es fr hi it pl pt ro tr uk ur');
});

it('finds a list by any form of the language code', () => {
  assert.equal(baseLanguage('pt-BR'), 'pt');
  assert.equal(lexiconFor('AR_eg'), lexiconFor('ar'));
  assert.equal(lexiconFor('xx'), undefined);
});

for (const { lang } of languages) {
  describe(`word list for ${lang}`, () => {
    const { lexicon } = lexiconFor(lang)!;

    it('has twelve months, none of them twice', () => {
      const months = lexicon.months!;
      assert.equal(months.length, 12);
      const names = months.flatMap(words).map((name) => normalise(name, lang).text);
      assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), []);
    });

    it('reads every month with a day', () => {
      lexicon.months!.forEach((names, index) => {
        const name = words(names)[0]!.replace('*', '');
        assert.deepEqual(values(`14 ${name} 2026`, lang, ['date']), [`date 2026-${String(index + 1).padStart(2, '0')}-14`], name);
      });
    });

    it('gives each number word one certain meaning', () => {
      const seen = new Map<string, string>();
      for (const [value, list] of Object.entries(lexicon.numbers ?? {})) {
        for (const word of words(list)) {
          assert.equal(seen.get(word), undefined, `${word} means ${seen.get(word)} and ${value}`);
          seen.set(word, value);
        }
      }
    });

    it('has tidy lists', () => {
      const lists = [lexicon.percent, lexicon.currencies, lexicon.abbreviations, ...Object.values(lexicon.negation ?? {}), ...(lexicon.months ?? [])];
      for (const list of lists) {
        for (const word of (list ?? 'x').split('|')) assert.ok(word !== '' && word === word.trim(), `'${word}' in '${list?.slice(0, 40)}'`);
      }
    });

    it('does not list a denial as a mere stand-in', () => {
      const { strong, soft, alike } = lexicon.negation ?? { strong: '' };
      const denials = new Set(words(strong));
      assert.deepEqual([...words(soft), ...words(alike)].filter((word) => denials.has(word)), []);
    });
  });
}
