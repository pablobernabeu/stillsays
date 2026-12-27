import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { lexiconFor, lexiconLanguages } from '../../src/engine/lexicon/index.ts';
import { guessLanguage, textDirection } from '../../src/engine/index.ts';
import { likelyLanguage } from '../../src/app/guess.ts';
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
    for (const [chosen, text] of [
      ['es', 'Tem de pagar no próprio dia. A escola vai enviar uma carta para a sua família antes da visita.'],
      ['uk', 'Вы должны прийти в четверг.'],
      ['ar', 'لطفاً پیش از پنجشنبه با کلینیک تماس بگیرید.'],
      ['zh', 'Please bring this letter with you to the clinic, and call us if you are not able to come.'],
    ] as const) {
      const guess = likelyLanguage(text)!;
      assert.notEqual(guess, chosen);
      assert.equal(mayQuestion(chosen, guess, text), true, `${guess} under ${chosen}`);
    }
    assert.equal(mayQuestion('pl', 'pl', 'Prosimy o telefon.'), false);
    for (const chosen of ['cs', 'und']) assert.equal(mayQuestion(chosen, 'pl', 'Prosimy o telefon.'.repeat(30)), false, chosen);
  });

  test('is not questioned where most letters belong to English names in a text of another script', () => {
    const text = '请携带预约信。地点：Department of Cardiology, The Riverside Hospital for Women and Children, 25 Mill Lane.';
    assert.equal(likelyLanguage(text), 'en');
    assert.equal(mayQuestion('zh', 'en', text), false);
    assert.equal(mayQuestion('es', 'en', text), true);
  });

  test('is not questioned because of a few words or names in another language', () => {
    const arabic = 'موعدك يوم الثلاثاء 14 أبريل الساعة 9:30 صباحا. يرجى الحضور قبل الموعد بربع ساعة وإحضار هذه الرسالة وقائمة بالأدوية. لا تأكل شيئا لمدة ست ساعات قبل الفحص، ويمكنك شرب الماء. إذا لم تتمكن من الحضور فاتصل بنا قبل يومين. هذه الرسالة متوفرة بلغات أخرى في موقعنا: اردو، پښتو، کوردی.';
    const russian = 'Ваш приём назначен на вторник, 14 апреля, в 9:30. Пожалуйста, приходите за 15 минут и возьмите с собой это письмо и список лекарств. Не ешьте за шесть часов до обследования, но воду пить можно. Если вы не сможете прийти, позвоните нам за два дня. Вас примет врач Олексій Шевченко.';
    const spanish = 'Su cita es el martes 14 de abril a las 9:30. Lugar: Department of Cardiology, The Royal Hospital for Women and Children, 25 Mill Lane.';
    for (const [chosen, text] of [['ar', arabic], ['ru', russian], ['es', spanish]] as const) {
      const guess = likelyLanguage(text)!;
      assert.notEqual(guess, chosen);
      assert.equal(mayQuestion(chosen, guess, text), false, chosen);
    }
    const capitals = 'YOUR APPOINTMENT IS ON TUESDAY. PLEASE BRING THIS LETTER AND THE LIST OF YOUR MEDICINES. DO NOT EAT FOR SIX HOURS BEFORE THE TEST.';
    assert.equal(mayQuestion('es', likelyLanguage(capitals)!, capitals), true);
    const ukrainian = 'Ваш прийом призначено на вівторок, 14 квітня. Будь ласка, візьміть із собою цей лист і список ліків.';
    assert.equal(mayQuestion('ru', likelyLanguage(ukrainian)!, ukrainian), true);
  });

  test('is not questioned by a short text whose signs another language shares', () => {
    for (const [chosen, text] of [
      ['ru', 'Оплатите счет до 5 мая.'],
      ['uk', 'Оплатити до 5 травня.'],
      ['ps', 'د ماشومانو کتابتون بند دی.'],
      ['ckb', 'نووسینگە دووشەممە داخراوە.'],
      ['ti', 'ናብ ሓኪም ደውሉ።'],
      ['lt', 'Gerkite po vieną tabletę per dieną.'],
      ['pt', 'Você precisa tomar três comprimidos por mês. O bebê já tem um ano.'],
    ] as const) {
      const guess = likelyLanguage(text)!;
      assert.notEqual(guess, chosen);
      assert.equal(mayQuestion(chosen, guess, text), false, chosen);
      const long = `${text} `.repeat(30);
      const guessOfLong = likelyLanguage(long)!;
      assert.equal(mayQuestion(chosen, guessOfLong, long), guessOfLong !== chosen, chosen);
    }
    // A timetable is long, and still holds few letters.
    const timetable = 'Понедельник 9:00-13:00, 14:00-17:00, тел. 0114 496 0321, доб. 11. '.repeat(6);
    assert.equal(likelyLanguage(timetable), 'bg');
    assert.equal(mayQuestion('ru', 'bg', timetable), false);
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
