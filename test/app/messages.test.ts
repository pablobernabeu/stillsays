import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import * as say from '../../src/app/messages.ts';
import type { Tally } from '../../src/app/places.ts';
import { finding } from './help.ts';

const names = say.sideNames('translation', { original: 'en', other: 'es' });
const rewrite = say.sideNames('rewrite', { original: 'en', other: 'en' });

const counts = (main: number, hints: number, negatives = 0, leftOut = false): Tally => ({ main, hints, negatives, leftOut });

describe('the summary', () => {
  test('counts in the singular and the plural', () => {
    assert.equal(say.summary(counts(1, 0), 'translation'), '1 place to look at');
    assert.equal(say.summary(counts(6, 2), 'translation'), '6 places to look at');
  });

  test('never opens with the good news when there are hints', () => {
    assert.equal(say.summary(counts(0, 1), 'translation'), '1 weaker hint to look at');
    assert.equal(say.summary(counts(0, 3), 'translation'), '3 weaker hints to look at');
  });

  test('says the agreed sentence when nothing is found, and how much the checks leave unseen', () => {
    assert.equal(say.summary(counts(0, 0), 'translation'), 'Nothing found by these checks. This does not mean that the translation is right.');
    assert.match(say.nothingFound('rewrite'), /that the rewrite is right\.$/);
    const unseen = say.summaryDetail(counts(0, 0), 'translation');
    assert.match(unseen, /^The checks look only at figures, dates, links, negatives and missing passages, so a wrong word or name goes unseen\./);
    assert.match(unseen, /something left out, the checks pointed to only about 1 in 4\.$/);
    // The share comes from translations, so a rewrite is not told it.
    assert.doesNotMatch(say.summaryDetail(counts(0, 0), 'rewrite'), /1 in 4/);
    assert.match(say.summaryDetail(counts(0, 0), 'rewrite'), /words such as ‘must’/);
  });

  test('never says that nothing was found when something was left out', () => {
    const none = counts(0, 0, 0, true);
    assert.equal(say.summary(none, 'translation'), 'These checks found nothing certain enough to show. This does not mean that the translation is right.');
    assert.match(say.summary(none, 'rewrite'), /^These checks found nothing certain enough to show\..* the rewrite is right\.$/);
    for (const some of [none, counts(0, 2, 0, true), counts(3, 1, 0, true)]) {
      for (const mode of ['translation', 'rewrite'] as const) {
        assert.doesNotMatch(`${say.summary(some, mode)} ${say.translationDone('hi', some, mode)}`, /Nothing found/);
        const detail = say.summaryDetail(some, mode);
        assert.equal(detail.split(say.leftOutHere(mode)).length, 2, 'said once');
        assert.ok(detail.endsWith(say.howMuchMissed(mode)));
        assert.ok(!say.summaryDetail({ ...some, leftOut: false }, mode).includes('are not shown'));
      }
    }
    // 'Them' has to stay beside the places that the heading counts.
    assert.match(say.summaryDetail(counts(3, 1, 0, true), 'translation'), /^1 weaker hint follows them\. Some findings are not shown, because in tests findings of their kind were false too often in this language\. A passage/);
    assert.match(say.leftOutHere('rewrite'), /false too often in rewrites\.$/);
  });

  test('repeats the caution also when there are findings', () => {
    assert.match(say.summaryDetail(counts(3, 1), 'translation'), /^1 weaker hint follows them\. A passage that is not listed may still be wrong\. The checks look only at/);
    assert.match(say.summaryDetail(counts(3, 0), 'translation'), /^A passage that is not listed may still be wrong\..* 1 in 4\.$/);
    assert.match(say.summaryDetail(counts(0, 2), 'rewrite'), /^This does not mean that the rewrite is right\. The checks look only at/);
  });

  test('names the hints about a lost ‘not’ before anybody opens a group', () => {
    assert.match(say.summaryDetail(counts(3, 2, 2), 'translation'), /^2 weaker hints follow them, all about a possible lost or added ‘not’\. /);
    assert.match(say.summaryDetail(counts(3, 5, 1), 'translation'), /^5 weaker hints follow them, 1 of them about a possible lost/);
    assert.match(say.summaryDetail(counts(3, 1, 1), 'translation'), /^1 weaker hint follows them, about a possible lost/);
    assert.match(say.summaryDetail(counts(0, 5, 1), 'translation'), /right\. Begin with the hint about a possible lost or added ‘not’\. The checks/);
    assert.match(say.negativesHeading(2), /^2 weaker hints about a possible lost/);
  });
});

describe('what is said of the two texts as a whole', () => {
  test('that they are the same, or do not belong together, takes the place of the count', () => {
    assert.equal(say.warningHeading({ kind: 'identical' }), 'The two versions are exactly the same');
    assert.equal(say.warningHeading({ kind: 'unrelated' }), 'These two texts may not belong together');
    assert.equal(say.warningHeading({ kind: 'cut-off', side: 'other', lastPair: 3, missing: 14 }), undefined);
  });

  test('that one stops early names the side, the size of the gap and the last words', () => {
    const cut = { kind: 'cut-off', side: 'other', lastPair: 3, missing: 14 } as const;
    assert.equal(
      say.warningText(cut, names, 'la última línea'),
      'The Spanish seems to stop early, after ‘la última línea’. Nothing in it corresponds to the last 14 passages of the English. Check that the file is complete.',
    );
    assert.match(say.warningText({ ...cut, side: 'original', missing: 1 }, names), /^The English seems .* the last passage of the Spanish\. Check/);
  });
});

describe('a finding in words', () => {
  test('names both sides by their language', () => {
    const changed = finding({ originalValue: '28', otherValue: '18' });
    assert.equal(say.findingSentence(changed, names), 'The English says ‘28’ and the Spanish says ‘18’.');
    assert.equal(say.findingQuestion(changed, names), 'Should the Spanish say ‘28’ here, as the English does?');
  });

  test('speaks of the original and the rewrite in the other mode', () => {
    const duty = finding({ check: 'obligation', originalValue: 'must', otherValue: 'should' });
    assert.equal(say.findingSentence(duty, rewrite), 'The original says ‘must’ and the rewrite says ‘should’.');
    assert.equal(say.askLabel('rewrite'), 'Ask the author');
  });

  test('keeps right-to-left words from moving the English around them', () => {
    assert.equal(say.quoted('۲۶ جولائی'), '‘⁨۲۶ جولائی⁩’');
    assert.equal(say.quoted(' 14 May\n2027 '), '‘14 May 2027’');
  });

  test('tells a lost negative from an added one', () => {
    const lost = finding({ check: 'negation', change: 'missing', originalValue: 'not' });
    const added = finding({ check: 'negation', change: 'added', otherValue: 'no' });
    assert.match(say.findingSentence(lost, names), /^The English says ‘not’, .* in the Spanish\.$/);
    assert.match(say.findingSentence(added, names), /^The Spanish says ‘no’, .* in the English\.$/);
  });

  test('has no empty quotation marks when only the English version shows the negative', () => {
    for (const change of ['missing', 'added'] as const) {
      const hidden = finding({ check: 'negation', change, basis: 'back-translation' });
      assert.doesNotMatch(say.findingSentence(hidden, names), /‘’/);
    }
  });

  test('passes on an innocent reason', () => {
    const converted = finding({ originalValue: '5 miles', otherValue: '8 km', note: 'likely-conversion' });
    assert.match(say.findingSentence(converted, names), /same amount in other units/);
    const word = finding({ change: 'missing', originalValue: '3', note: 'may-be-in-words' });
    assert.match(say.findingSentence(word, names), /as a word/);
  });

  test('says what differs when the figure itself is the same', () => {
    const dose = finding({ originalValue: '5 mg', otherValue: '5 g', note: 'unit-differs' });
    assert.match(say.findingSentence(dose, names), /says ‘5 g’\. The figure is the same, but its unit/);
    const limit = finding({ originalValue: 'up to 5', otherValue: 'at least 5', note: 'limit-differs' });
    assert.match(say.findingSentence(limit, names), /limit may be turned round/);
    const day = finding({ check: 'date', originalValue: 'Wednesday', otherValue: 'martes', note: 'weekday-differs' });
    assert.equal(say.findingQuestion(day, names), 'Do both name the same day of the week?');
    const swapped = finding({ check: 'date', originalValue: '4/5/2027', otherValue: '5/4/2027', note: 'places-exchanged' });
    assert.match(say.findingSentence(swapped, names), /day and the month/);
    const by = finding({ check: 'date', originalValue: 'by 5 May', otherValue: 'después del 5 de mayo', note: 'limit-differs' });
    assert.match(say.findingSentence(by, names), /The date is the same, but the limit/);
  });

  test('explains two figures that look the same', () => {
    const alike = finding({ originalValue: '1,125 mg', otherValue: '1.125 mg', strength: 'weak' });
    assert.match(say.findingSentence(alike, names), /can stand for thousands in one language and for decimals in the other\.$/);
    assert.equal(say.findingQuestion(alike, names), 'Is it the same amount for readers of both languages?');
    const freezer = finding({ originalValue: '18°C', otherValue: '18 °C', note: 'unit-differs' });
    assert.match(say.findingSentence(freezer, names), /Only one of the two has a minus sign/);
    assert.equal(say.findingQuestion(freezer, names), 'Are both below zero, or both above it?');
    const evening = finding({ check: 'time', originalValue: '9am', otherValue: '9' });
    assert.match(say.findingSentence(evening, names), /one may mean the morning and the other the evening\.$/);
    const phone = finding({ originalValue: '01632 960 147', otherValue: '01632 960 174' });
    assert.doesNotMatch(say.findingSentence(phone, names), /thousands/);
  });

  test('counts the passages where the end of a text is missing', () => {
    const spans = Array.from({ length: 12 }, (_, segment) => ({ segment, start: 0, end: 5 }));
    const end = finding({ check: 'passage', change: 'missing', original: spans, other: [] });
    assert.equal(say.findingSentence(end, names), 'The English has 12 passages in a row with no clear counterpart in the Spanish.');
    assert.match(say.findingSentence({ ...end, original: spans.slice(0, 2) }, names), /^The English has a passage with/);
  });

  test('says what is never checked, and more where the word lists are short', () => {
    const [all, some, none] = [{ limits: true, multipliers: true }, { limits: false, multipliers: true }, { limits: false, multipliers: false }];
    assert.doesNotMatch(say.neverChecked('translation', 'es', all).join('\n'), /Days of the week|times smaller/);
    const somali = say.neverChecked('translation', 'so', some).join('\n');
    assert.match(somali, /^Days of the week.* in Somali\.$/m);
    assert.doesNotMatch(somali, /times smaller/);
    assert.match(say.neverChecked('translation', 'ru', none).join('\n'), /^Words such as ‘thousand’ and ‘million’ in Russian, which the page cannot read\. .* times smaller than in the English\.$/m);
    assert.match(say.neverChecked('translation', 'und', none).join('\n'), /‘million’ in this language, /);
  });

  test('says under both tabs which changes to figures pass', () => {
    for (const mode of ['translation', 'rewrite'] as const) {
      const lines = say.neverChecked(mode, mode === 'rewrite' ? 'en' : 'es', { limits: true, multipliers: true });
      for (const part of ['‘once a week’', '‘twice’', 'One of two equal figures', 'telephone number or a reference number', '< and >', '‘half’', '‘14³⁰’']) {
        assert.equal(lines.filter((line) => line.includes(part)).length, 1, `${mode}: ${part}`);
      }
      assert.equal(lines.some((line) => line.includes('changed places')), mode === 'translation');
      // In English, a comma can only mark thousands.
      assert.equal(lines.some((line) => line.includes('‘5.000’')), mode === 'translation');
      // Between two English texts, 'half' in place of 'two' is reported.
      assert.equal(lines.some((line) => line.includes('‘one’ and ‘two’ in words')), mode === 'translation');
      for (const line of lines) assert.match(line, /^[A-Z].*\.$/);
    }
  });

  test('every kind of finding gives a sentence and a question without gaps', () => {
    const checks = ['number', 'date', 'time', 'link', 'negation', 'obligation', 'passage'] as const;
    const notes = [
      undefined, 'likely-conversion', 'may-be-in-words', 'count-differs', 'unit-differs', 'limit-differs', 'places-exchanged', 'weekday-differs',
    ] as const;
    for (const check of checks) {
      for (const change of ['changed', 'missing', 'added'] as const) {
        for (const note of notes) {
          const values = {
            ...(change === 'added' ? {} : { originalValue: 'a' }),
            ...(change === 'missing' ? {} : { otherValue: 'b' }),
          };
          const one = finding({ check, change, ...values, ...(note ? { note } : {}) });
          for (const text of [say.findingSentence(one, names), say.findingQuestion(one, names)]) {
            assert.match(text, /^[A-Z].*[.?]$/, text);
            assert.doesNotMatch(text, /undefined|‘’| {2}/, text);
          }
        }
      }
    }
  });
});

describe('languages', () => {
  test('are named as people in the United Kingdom name them', () => {
    assert.equal(say.languageName('ur'), 'Urdu');
    assert.equal(say.languageName('bn'), 'Bengali');
    assert.equal(say.languageOption('es'), 'Spanish (español)');
    assert.equal(say.languageOption('und'), 'Another language');
  });

  test('that differ from the choice are named, with a way to change it', () => {
    assert.equal(say.otherLanguage('other', 'pt', 'es'), 'The translation looks like Portuguese, but Spanish is chosen.');
    assert.equal(say.otherLanguage('original', 'cy', 'pl'), 'The original looks like Welsh, but Polish is chosen.');
    assert.equal(say.changeLanguage('pt'), 'Change to Portuguese');
    assert.equal(say.changeLanguage('und'), 'Choose ‘Another language’');
  });

  test('that are not in the list are called by their role', () => {
    const unknown = say.sideNames('translation', { original: 'en', other: 'und' });
    assert.deepEqual(unknown.the, { original: 'the original', other: 'the translation' });
    assert.equal(unknown.heading.other, 'Translation');
  });

  test('that cannot be guessed are asked for, and nothing is said of the length of the text', () => {
    const asked = say.languageProblem({ kind: 'unknown', side: 'other' }, 'translation');
    assert.equal(asked, 'Choose the language of the translation. The page cannot tell it from this text.');
  });
});

/** The wording ties 'about 1 in 4' together with spaces that do not break. */
const plain = (text: string): string => text.replaceAll('\u00a0', ' ');

describe('shares in words', () => {
  test('match what people say', () => {
    assert.equal(plain(say.shareInWords(0.26)), 'about 1 in 4');
    assert.equal(plain(say.shareInWords(0.021)), 'about 1 in 45');
    assert.equal(plain(say.shareInWords(0.5)), 'about 1 in 2');
    assert.equal(plain(say.shareInWords(0.66)), 'about 2 in 3');
  });

  test('never turn a small share into none, or a large one into all', () => {
    assert.equal(plain(say.shareInWords(0.001)), 'fewer than 1 in 100');
    assert.equal(plain(say.shareInWords(0.99)), 'nearly all');
  });

  test('that are complete are named together', () => {
    assert.equal(
      say.missedNone([{ group: 'date', planted: 213 }, { group: 'time', planted: 28 }]),
      'They missed none of the changed dates (213 tested) or the changed times (28 tested, a small test).',
    );
  });

  test('carry the number tested, and say when the test was small', () => {
    assert.equal(
      plain(say.missedInTests('negation', 'es', 'translation', { planted: 420, caught: 310 })),
      'In tests, these checks missed about 1 in 4 lost negatives in Spanish (420 tested).',
    );
    assert.match(plain(say.missedShare('link', { planted: 40, caught: 40 })), /^none of the changed links \(40 tested, a small test\)$/);
  });
});

describe('main findings and hints in the tests', () => {
  test('are told apart where the difference matters', () => {
    assert.equal(
      plain(say.missedShare('negation', { planted: 300, caught: 217, caughtMain: 163 })),
      'about 1 in 4 lost negatives (300 tested), and found about 1 in 6 only as weaker hints',
    );
    assert.match(plain(say.missedShare('paragraph', { planted: 150, caught: 124, caughtMain: 0 })), /found the others only as weaker hints$/);
    assert.equal(plain(say.missedShare('number', { planted: 746, caught: 743, caughtMain: 714 })), 'fewer than 1 in 100 changed numbers (746 tested)');
    assert.equal(plain(say.missedShare('sentence', { planted: 150, caught: 0, caughtMain: 0 })), 'all sentences that were left out (150 tested)');
  });

  test('false flags name the main findings among them, and the texts that they were counted in', () => {
    assert.match(say.falseFlagsInTests(2.53, 0.91, 40), /raised 2\.5 false flags on average, 0\.9 of them among the main findings\.$/);
    assert.match(say.falseFlagsInTests(0, 0, 40), /raised no false flags on average\.$/);
    const untouched = say.testedOn([{ corpus: 'WMT24++', use: 'untouched' }, { corpus: 'Invented letters', use: 'untouched' }]);
    assert.match(untouched, /^These figures come from news.*\(WMT24\+\+\) and letters .* translated by a language model\. The texts were read once, after the rules had been fixed\.$/);
    const again = say.testedOn([{ corpus: 'FLORES-200 and NTREX-128', use: 'second use' }]);
    assert.match(again, /read once before the rules were last changed, so the figures may be kinder/);
    assert.equal(say.testedOn([]), '');
  });

  test('the verdicts on false flags name the judge and say that no person checked them', () => {
    const verdicts = { real: 1, harmless: 2, false: 37, unsure: 0, unjudged: 0 };
    const text = say.judgedFlags(verdicts, { by: 'Claude Opus 5.5', date: '2026-12-17' });
    assert.match(text, /^Claude Opus 5\.5, a language model, read the 40 main findings on those texts without being told how they arose\./);
    assert.match(text, /37 to point to no difference, 2 to a true difference .* and 1 to a real difference that could mislead a reader\. No person/);
    assert.equal(say.judgedFlags({ ...verdicts, real: 0, harmless: 0, false: 0 }, undefined), '');
    assert.match(say.verdictsJudge({ by: 'Claude Opus 5.5', date: '2026-12-17' }), /^Claude Opus 5\.5, a language model, judged .* on 17 December 2026\. .* No person has checked these verdicts\.$/);
  });

  test('a percentage never claims that everything or nothing was caught', () => {
    assert.deepEqual([0.9987, 1, 0.003, 0, 0.724].map(say.percentage), ['over 99%', '100%', 'under 1%', '0%', '72%']);
  });
});

describe('errors', () => {
  test('each has a sentence that says what to do or what happened', () => {
    for (const code of ['not-a-docx', 'encrypted', 'too-large', 'damaged', 'empty'] as const) {
      assert.match(say.readError(code), /\.$/);
    }
    for (const found of ['old-word', 'pdf', 'rtf', 'open-document', 'spreadsheet', 'presentation', 'image', 'other'] as const) {
      assert.match(say.readError('not-a-docx', found), /\.$/);
    }
    for (const code of ['offline', 'unavailable', 'checksum', 'no-memory', 'unsupported', 'cancelled', 'engine'] as const) {
      assert.match(say.translateError(code, 'ur'), /\.$/);
    }
  });
});

describe('the promise', () => {
  const source = readFileSync(new URL('../../src/app/messages.ts', import.meta.url), 'utf8');

  test('no word of approval appears anywhere', () => {
    assert.doesNotMatch(source, /\b(?:safe|verified|correct|accurate|passed|certified|approved|perfect)\b/i);
  });

  test('a language without tests says so wherever it is chosen', () => {
    const support = { lang: 'de', now: ['number'], afterTranslation: [], tested: false } as const;
    assert.match(say.languageSupport({ ...support, now: [...support.now], afterTranslation: [] }), /have not been tested in German, so everything that they find is shown as a hint\.$/);
    assert.match(say.neverTested('de'), /Nobody knows/);
  });

  test('names the hints that are left out of a check, for any check', () => {
    assert.equal(
      say.hintsSwitchedOff('number', 'fa', 'translation'),
      'Numbers that the check is less sure of, such as those missing or added with no other in their place, and amounts that may have been put into other units. In tests, such hints were false too often in Persian, so they are left out.',
    );
    assert.match(say.hintsSwitchedOff('passage', 'hi', 'translation'), /^Added or missing passages that the check is less sure of\. .* in Hindi, so they are left out\.$/);
    assert.equal(
      say.wordListSwitchedOff('ar'),
      'Negatives that only the word list is sure of, and not the English version. In tests, they were false too often in Arabic, so they are left out.',
    );
    assert.match(say.hintsSwitchedOff('obligation', 'en', 'rewrite'), /^Obligation words that the check is less sure of\. .* in English rewrites,/);
  });

  test('the offer of a translation says what it adds', () => {
    assert.match(say.translationOffer('tr', 'new'), /lost negatives and missing sentences in Turkish/);
    assert.match(say.translationOffer('pl', 'firmer', 'downloaded'), /surer of a lost ‘not’.* already on this computer\.$/);
    assert.doesNotMatch(say.translationOffer('es', 'none', 2e7), /negative|‘not’/);
  });

  test('the sheet of questions states the limits, and when a person must check the text', () => {
    assert.match(say.questionsLimits('translation'), /a passage that is not listed may still be wrong\..* 1 in 4\. Each place is a question/);
    assert.match(say.questionsWhenToAsk('translation'), /health information for patients.* checked by a qualified translator who did not make it/);
    assert.match(say.questionsWhenToAsk('rewrite'), /checked by somebody qualified in the subject/);
    assert.equal(say.questionsNone('translation'), 'No question was raised. That is no sign that the translation is right.');
  });
});

describe('what an example says about itself', () => {
  test('adds up', () => {
    assert.equal(
      say.exampleNote(5, 3, 1, ['x']),
      'This example has five planted errors, and the checks list three of them as main findings. One more can be confirmed after the translation into English. The checks never find this one: x.',
    );
  });
});

describe('the copy for use without a connection', () => {
  test('says what became of a request to keep it, and what to do next', () => {
    assert.equal(say.keepOutcome('kept'), say.copyKept());
    assert.match(say.keepOutcome('failed'), /could not be kept\. Check the internet connection and try again\.$/);
    assert.equal(say.keepOutcome('timed out'), 'The browser took too long to keep the copy, so it was not kept. Close any other tabs of this site, then reload this page and try again.');
    // Removed in another tab while it was being made, which no connection could have prevented.
    assert.equal(say.keepOutcome('removed'), 'The copy was removed while it was being made, probably in another tab of this site, so it was not kept. Try again if you still want one.');
  });
});
