import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as edits from '../../bench/edits.ts';
import type { SentenceEdit } from '../../bench/edits.ts';
import { randomFrom } from '../../bench/random.ts';

/** Every outcome of an edit over many seeds. */
function outcomes(edit: SentenceEdit, text: string, lang = 'en'): string[] {
  const found = new Set<string>();
  for (let seed = 0; seed < 60; seed++) found.add(edit(text, lang, randomFrom(`test ${seed}`))?.text ?? '');
  return [...found];
}

describe('figures', () => {
  it('changes one digit and nothing else', () => {
    for (const text of outcomes(edits.changeDigit, 'Pague 250 libras.')) {
      const digits = /^Pague ([1-9]\d\d) libras\.$/.exec(text)![1]!;
      assert.equal([...digits].filter((digit, at) => digit !== '250'[at]).length, 1);
    }
  });

  it('keeps the digits of the script', () => {
    for (const text of outcomes(edits.replaceNumber, 'صرف ۴۵ دن')) assert.match(text, /^صرف [۰-۹]{2} دن$/);
    for (const text of outcomes(edits.shiftByTen, '৩০ দিন')) assert.ok(['৩ দিন', '৩০০ দিন'].includes(text), text);
  });

  it('swaps neighbours that differ', () => {
    assert.deepEqual(outcomes(edits.swapDigits, 'Son 35 días.'), ['Son 53 días.']);
    assert.deepEqual(outcomes(edits.swapDigits, 'Son 33 días.'), ['']);
    assert.deepEqual(outcomes(edits.swapDigits, 'Son 20 días.'), ['']);
  });

  it('leaves names, years, times and addresses alone', () => {
    for (const text of ['La COVID-19 llegó.', 'El virus H1N1', 'Desde 2019.', 'A las 10:30.', 'Vea www.gov.uk/form-27 ahora.']) {
      assert.deepEqual(outcomes(edits.changeDigit, text), [''], text);
    }
  });

  it('never makes a factor of ten inside a longer figure', () => {
    assert.deepEqual(outcomes(edits.shiftByTen, 'Cuesta 1.500 euros.'), ['']);
  });

  it('replaces number words but not fractions', () => {
    assert.ok(outcomes(edits.replaceNumberWord, 'Wait three days.').every((text) => /^Wait (?!three)\w+ days\.$/.test(text)));
    assert.deepEqual(outcomes(edits.replaceNumberWord, 'Pay two-thirds of it.'), ['']);
  });
});

describe('dates and times', () => {
  it('changes the day before or after the month', () => {
    assert.ok(outcomes(edits.changeDay, 'Reply by 14 May 2026.').every((text) => /^Reply by (?!14 )\d{1,2} May 2026\.$/.test(text)));
    assert.ok(outcomes(edits.changeDay, 'Reply by May 14, 2026.').every((text) => /^Reply by May (?!14,)\d{1,2}, 2026\.$/.test(text)));
  });

  it('tells a month from a name or a verb', () => {
    for (const text of ['You may go.', 'June Brown called.', 'They march on.', 'It may take 3 days.']) {
      assert.deepEqual(outcomes(edits.changeMonth, text), [''], text);
    }
    assert.ok(outcomes(edits.changeMonth, 'It opens in June.').every((text) => /^It opens in (?!June)\w+\.$/.test(text)));
  });

  it('keeps times possible', () => {
    for (const text of outcomes(edits.changeHour, 'Come at 2.30pm.')) assert.match(text, /^Come at (?!2\.)(?:[1-9]|1[01])\.30pm\.$/);
    assert.deepEqual(outcomes(edits.changeHour, 'It weighs 2.30 kg.'), ['']);
  });
});

describe('addresses', () => {
  it('stands before the full stop and differs after the change', () => {
    const text = edits.withAddress('यह पढ़ें।', 'www.gov.uk/council-tax');
    assert.equal(text, 'यह पढ़ें (www.gov.uk/council-tax)।');
    for (const changed of outcomes(edits.changeLink, text)) {
      assert.notEqual(changed, text);
      assert.match(changed, /^यह पढ़ें \(\S+\)।$/);
    }
  });
});

describe('negation', () => {
  it('takes a negation out of English', () => {
    assert.deepEqual(outcomes(edits.removeNegation, 'You do not need it.'), ['You do need it.']);
    assert.deepEqual(outcomes(edits.removeNegation, 'You can’t reply.'), ['You can reply.']);
    assert.deepEqual(outcomes(edits.removeNegation, 'It is not only for you.'), ['']);
    assert.deepEqual(outcomes(edits.removeNegation, 'Is it not for you?'), ['']);
  });

  it('puts one into English', () => {
    assert.deepEqual(outcomes(edits.addNegation, 'You can reply.'), ['You cannot reply.']);
    assert.deepEqual(outcomes(edits.addNegation, 'You must pay.'), ['You must not pay.']);
    assert.deepEqual(outcomes(edits.addNegation, 'You must pay, or it will never end.'), ['']);
  });

  it('works by the cues of the other language', () => {
    assert.deepEqual(outcomes(edits.removeNegation, 'No necesita visado.', 'es'), ['Necesita visado.']);
    assert.deepEqual(outcomes(edits.removeNegation, 'No viene nadie.', 'es'), ['']);
    assert.deepEqual(outcomes(edits.removeNegation, 'Il ne peut pas venir.', 'fr'), ['Il peut venir.']);
    assert.deepEqual(outcomes(edits.addNegation, 'Wizyta jest bezpłatna.', 'pl'), ['Wizyta nie jest bezpłatna.']);
    assert.deepEqual(outcomes(edits.addNegation, 'یہ مفت ہے۔', 'ur'), ['یہ مفت نہیں ہے۔']);
    assert.deepEqual(outcomes(edits.removeNegation, 'यह सही नहीं है।', 'hi'), ['यह सही है।']);
    assert.deepEqual(outcomes(edits.removeNegation, 'এটি করা যাবে না।', 'bn'), ['এটি করা যাবে।']);
  });

  it('has no cues for a language without a word list', () => {
    assert.equal(edits.removeNegation('Ne punon.', 'sq', randomFrom('x')), undefined);
  });
});

describe('obligation', () => {
  it('weakens a duty', () => {
    assert.deepEqual(outcomes(edits.mustToShould, 'You must pay.'), ['You should pay.']);
    assert.deepEqual(outcomes(edits.mustToMay, 'You must not pay.'), ['']);
    assert.deepEqual(outcomes(edits.willToMay, 'You will get a letter.'), ['You may get a letter.']);
  });
});
