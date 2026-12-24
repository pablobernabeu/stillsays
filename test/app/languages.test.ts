import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { lexiconFor, lexiconLanguages } from '../../src/engine/lexicon/index.ts';
import { guessLanguage, textDirection } from '../../src/engine/index.ts';
import type { Evidence, LanguageStatus } from '../../src/engine/types.ts';
import { languageProblem, listedLanguages, mayQuestion, readsLimits, readsMultipliers, supportFor, supportLevel, WITH_MODEL, WORD_LISTS } from '../../src/app/languages.ts';
import { languageName } from '../../src/app/messages.ts';
import { modelLanguages } from '../../src/translate/models.ts';
import { fixtureEvidence } from './help.ts';

const withDisplay = (lang: string, display: LanguageStatus['display']): Evidence => ({
  generated: '', engineVersion: '', releaseRule: { main: 1, hint: 3, sentences: 40 }, rows: [],
  languages: [{ lang, name: lang, nativeName: lang, display, weakDisplay: {} }],
});

describe('the brief list of what the engine knows', () => {
  test('is the same as the word lists', () => {
    const fromEngine = lexiconLanguages()
      .filter(({ lang, months, negation }) => lang !== 'en' && (months || negation))
      .map(({ lang, months, negation }) => [lang, [...(months ? ['date'] : []), ...(negation ? ['negation'] : [])]]);
    assert.deepEqual(WORD_LISTS, Object.fromEntries(fromEngine));
  });

  test('knows where days of the week and limits are read', () => {
    for (const { lang } of listedLanguages()) {
      const lexicon = lexiconFor(lang);
      assert.equal(readsLimits(lang), lexicon?.weekdays !== undefined && lexicon.limits !== undefined, lang);
    }
  });

  test('knows where words such as ‘thousand’ are read', () => {
    for (const lang of ['en', 'und', ...listedLanguages().map((support) => support.lang)]) {
      assert.equal(readsMultipliers(lang), lexiconFor(lang)?.scaleAfter !== undefined, lang);
    }
  });

  test('is the same as the models', () => {
    assert.deepEqual([...WITH_MODEL].sort(), modelLanguages().sort());
  });
});

describe('the list of languages', () => {
  const listed = new Map(listedLanguages().map((support) => [support.lang, support]));

  test('has those with word lists, those with a model only, and those with neither', () => {
    assert.equal(supportLevel(listed.get('es')!), 'words');
    assert.equal(supportLevel(listed.get('tr')!), 'translation');
    for (const lang of ['so', 'pa', 'ps', 'ti', 'ckb']) assert.equal(supportLevel(listed.get(lang)!), 'figures', lang);
  });

  test('does not offer English as a foreign language', () => {
    assert.ok(!listed.has('en'));
  });

  test('sets apart what was never tested, once the results are there', () => {
    const evidence = fixtureEvidence();
    assert.equal(supportLevel(supportFor('de', evidence)), 'untested');
    assert.equal(supportLevel(supportFor('es', evidence)), 'words');
    // Without the results nobody can say, so the list stays as it is.
    assert.equal(supportFor('de').tested, undefined);
    assert.equal(supportLevel(supportFor('de')), 'translation');
  });

  test('does not promise a check that the tests switched off', () => {
    const evidence = withDisplay('es', { negation: { rules: 'off' } });
    assert.ok(!supportFor('es', evidence).now.includes('negation'));
    assert.equal(supportLevel(supportFor('es', evidence)), 'translation');
  });

  test('a language that is not listed gets the checks that need no words', () => {
    assert.deepEqual(supportFor('und'), { lang: 'und', now: ['number', 'time', 'link'], afterTranslation: [], tested: undefined });
  });
});

describe('one code for each language', () => {
  const published = JSON.parse(readFileSync(new URL('../../public/evidence.json', import.meta.url), 'utf8')) as Evidence;
  const listed = listedLanguages(published).map(({ lang }) => lang);

  test('no name stands in the list twice', () => {
    const names = listed.map(languageName);
    assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), []);
    assert.ok(!listed.includes('ku'), 'Sorani is ckb everywhere');
  });

  test('Sorani is guessed under the code that the results use, and runs from right to left', () => {
    assert.equal(guessLanguage('ئەمە نامەیەکە بۆ ئێوە لەگەڵ هەموو زانیارییەکان. تکایە پەیوەندیمان پێوە بکەن ئەگەر پرسیارتان هەیە.'), 'ckb');
    assert.ok(published.languages.some(({ lang }) => lang === 'ckb'));
    assert.equal(textDirection('ckb'), 'rtl');
  });
});

describe('a language chosen by hand', () => {
  test('is questioned where the text looks like another one', () => {
    for (const [chosen, guess] of [['es', 'pt'], ['uk', 'ru'], ['ar', 'fa'], ['bg', 'uk']] as const) assert.equal(mayQuestion(chosen, guess, true), true, chosen);
    assert.equal(mayQuestion('pl', 'pl', false), false);
    for (const chosen of ['cs', 'und']) assert.equal(mayQuestion(chosen, 'pl', false), false, chosen);
  });

  test('is not questioned by a short text that only lacks the letters of that language', () => {
    for (const [chosen, text] of [
      ['ru', 'Оплатите счет до 5 мая.'],
      ['uk', 'Оплатити до 5 травня.'],
      ['ps', 'د ماشومانو کتابتون بند دی.'],
      ['ckb', 'نووسینگە دووشەممە داخراوە.'],
      ['ti', 'ናብ ሓኪም ደውሉ።'],
    ] as const) {
      const guess = guessLanguage(text)!;
      assert.notEqual(guess, chosen);
      assert.equal(mayQuestion(chosen, guess, true), false, chosen);
      assert.equal(mayQuestion(chosen, guess, false), true, chosen);
    }
  });
});

describe('before a comparison', () => {
  test('a translation needs both languages', () => {
    assert.deepEqual(languageProblem('translation', { original: 'en', other: undefined }), { kind: 'unknown', side: 'other' });
    assert.equal(languageProblem('translation', { original: 'ur', other: 'en' }), undefined);
  });

  test('two English texts belong under the other tab, and so do two languages', () => {
    assert.deepEqual(languageProblem('translation', { original: 'en', other: 'en' }), { kind: 'both-english' });
    assert.equal(languageProblem('rewrite', { original: 'en', other: 'pl' })?.kind, 'not-english');
    assert.equal(languageProblem('rewrite', { original: undefined, other: 'en' }), undefined);
  });
});
