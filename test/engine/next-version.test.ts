/**
 * Faults of version 0.2.0 of the checks that came to light after its rules had
 * been frozen. The released engine stays as it is, so each test below pins the
 * fault down as it stands, and the next version of the checks is to mend it
 * and turn the expectation round. docs/DESIGN.md lists the same faults.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { guessLanguage } from '../../src/engine/index.ts';
import { brief, pairOf, rewrite } from './help.ts';

/** What the checks report of an English sentence beside a version of it. Two English texts are a rewrite. */
const found = (english: string, lang: string, other: string): string[] =>
  brief((lang === 'en' ? rewrite(english, other) : pairOf(english, lang, other)).findings);

describe('faults of version 0.2.0, kept for the next version of the checks', () => {
  // Neither the letters of Persian typed on an Arabic keyboard nor accents written one by one are known to it.
  it('takes Persian typed with the Arabic yeh for Arabic, and Vietnamese with separate accents for Filipino', () => {
    assert.equal(guessLanguage('لطفاً پيش از ساعت يازده با كلينيك تماس بگيريد.'), 'ar');
    assert.equal(guessLanguage('Vui lòng đến phòng khám lúc chín giờ sáng thứ năm. Quý vị không được ăn trong sáu giờ trước khi khám. Hãy mang theo danh sách thuốc.'.normalize('NFD')), 'tl');
  });

  // Its list of frequent words has 'de' and 'la' under Romanian and not under Spanish. The page makes up for it in src/app/guess.ts.
  it('takes a short letter in Spanish for Romanian', () => {
    assert.equal(guessLanguage('La reunión de padres de la clase de tercero es el jueves 4 de marzo a las 17:00 en la sala de música de la escuela.'), 'ro');
  });

  // Medical journals in the house style of The Lancet write decimals with a raised dot. In Bio-MQM, read on
  // 19 December 2026, 146 of the 267 main findings stood in English sentences that write decimals this way.
  it("reads a decimal written with a raised dot ('13·4') as two figures", () => {
    const { findings } = pairOf('Mortality fell to 13·4 per cent in 2019.', 'es', 'La mortalidad bajó al 13,4 % en 2019.');
    assert.deepEqual(brief(findings), ['strong number changed 4 per cent > 13,4 %', 'weak number missing 13']);
  });

  it('reads the same decimal with a full stop as one figure', () => {
    const { findings } = pairOf('Mortality fell to 13.4 per cent in 2019.', 'es', 'La mortalidad bajó al 13,4 % en 2019.');
    assert.deepEqual(brief(findings), []);
  });

  it.todo("reads '13·4' as one figure, the same as '13.4' and '13,4'");

  it('passes over a figure of a sentence repeated in place of another that stands there twice', () => {
    const dose = 'Take 2 tablets 4 times a day for 2 weeks.';
    assert.deepEqual(found(dose, 'es', 'Tome 4 comprimidos 4 veces al día durante 2 semanas.'), []);
    assert.deepEqual(found(dose, 'en', 'Take 4 tablets 4 times a day for 2 weeks.'), []);
    assert.deepEqual(found('Come on 3 March, 10 March and 3 April.', 'fr', 'Venez le 3 mars, le 10 mars et le 10 avril.'), []);
    // So does one of two equal figures that was left out or added.
    assert.deepEqual(found(dose, 'es', 'Tome los comprimidos 4 veces al día durante 2 semanas.'), []);
    assert.deepEqual(found(dose, 'en', 'Take the tablets 4 times a day for 2 weeks.'), []);
    assert.deepEqual(found('Take 2 tablets 4 times a day.', 'es', 'Tome 2 comprimidos 4 veces al día durante 2 días.'), []);
    // And so does one that was given another unit.
    assert.deepEqual(found(dose, 'es', 'Tome 2 comprimidos 4 veces al día durante 2 meses.'), []);
    assert.deepEqual(found(dose, 'en', 'Take 2 tablets 4 times a day for 2 months.'), []);
    // The old figure is reported once nothing else in the sentence answers for it.
    assert.deepEqual(found('Take 2 tablets 4 times a day for 3 weeks.', 'es', 'Tome 4 comprimidos 4 veces al día durante 3 semanas.'), ['strong number changed 2 > 4']);
  });

  it.todo('gives a hint that joins two such figures');

  it('passes over an amount 100, 1,000 or a million times too small in a language without a list of multipliers', () => {
    assert.deepEqual(found('The fine is £1,000.', 'ru', 'Штраф составляет 10 фунтов.'), []);
    assert.deepEqual(found('The fine is £5,000.', 'zh', '罚款为 5 英镑。'), []);
    assert.deepEqual(found('The grant is £5 million.', 'de', 'Der Zuschuss beträgt 5 Pfund.'), []);
    // A wrong word passes as well, also where it makes the amount too large.
    assert.deepEqual(found('The grant is £5 million.', 'de', 'Der Zuschuss beträgt 5 Milliarden Pfund.'), []);
    assert.deepEqual(found('The fee is £5.', 'de', 'Die Gebühr beträgt 5 Millionen Pfund.'), []);
    const original = pairOf('The fee is £5,000.', 'de', 'Die Gebühr beträgt 5 Pfund.');
    assert.deepEqual(brief(original.findings), []);
    // A figure that is too large and has no mark for thousands, ten times too small or in Spanish, which has a list of multipliers, is reported.
    assert.deepEqual(found('The fee is £5.', 'de', 'Die Gebühr beträgt 500 Pfund.'), ['strong number changed £5 > 500']);
    assert.deepEqual(found('The fine is £1,000.', 'ru', 'Штраф составляет 100 фунтов.'), ['strong number changed £1,000 > 100']);
    assert.deepEqual(found('The fine is £1,000.', 'es', 'La multa es de 10 libras.'), ['strong number changed £1,000 > 10 libras']);
  });

  it("passes over '5.000' or '5,000' beside '5' in every language but English", () => {
    assert.deepEqual(found('The fee is £5.', 'es', 'La tarifa es de 5.000 libras.'), []);
    assert.deepEqual(found('The fee is £5.', 'ur', 'فیس 5,000 پاؤنڈ ہے۔'), []);
    assert.deepEqual(found('The grant is £5 million.', 'es', 'La subvención es de 5.000 millones de libras.'), []);
    assert.deepEqual(found('The fee is £5.', 'es', 'La tarifa es de 5000 libras.'), ['strong number changed £5 > 5000 libras']);
    assert.deepEqual(found('The fee is £5.', 'en', 'The fee is £5,000.'), ['strong number changed £5 > £5,000']);
  });

  it.todo("decides whether the mark in '5.000' stands for thousands or decimals");

  it.todo('reads multipliers in every listed language, and reports such an amount where none follows');

  it('passes over a telephone or reference number with its groups of digits in another order', () => {
    const call = 'Ring 0114 496 0852.';
    assert.deepEqual(found(call, 'es', 'Llame al 0114 0852 496.'), []);
    assert.deepEqual(found(call, 'en', 'Ring 0114 0852 496.'), []);
    assert.deepEqual(found('Your NHS number is 943 476 5919.', 'es', 'Su número del NHS es 476 943 5919.'), []);
    assert.deepEqual(found('Quote the reference 1234 5678.', 'en', 'Quote the reference 5678 1234.'), []);
    assert.deepEqual(found(call, 'es', 'Llame al 0114 496 0825.'), ['strong number changed 0114 496 0852 > 0114 496 0825']);
  });

  it.todo('accepts only the exact reverse of a telephone number, and only beside a text that runs from right to left');

  it('passes over a change in how often something happens or is paid', () => {
    assert.deepEqual(found('Take 10 mg once a week.', 'es', 'Tome 10 mg una vez al día.'), []);
    assert.deepEqual(found('Take 10 mg once a week.', 'en', 'Take 10 mg once a day.'), []);
    assert.deepEqual(found('The rent is £120 per week.', 'es', 'El alquiler es de 120 £ al mes.'), []);
    assert.deepEqual(found('Take it once a day.', 'es', 'Tómelo dos veces al día.'), []);
    assert.deepEqual(found('Take it twice a day.', 'en', 'Take it once a day.'), []);
    // After a noun, the period is read as a length of time of its own.
    assert.deepEqual(found('Take 2 tablets a day.', 'en', 'Take 2 tablets a week.'), ['strong number changed a day > a week (unit-differs)']);
    assert.deepEqual(found('Take it every 6 hours.', 'es', 'Tómelo cada 8 horas.'), ['strong number changed 6 > 8']);
    assert.deepEqual(found('Take it for 2 weeks.', 'es', 'Tómelo durante 2 días.'), ['strong number changed 2 weeks > 2 días (unit-differs)']);
  });

  it.todo('gives a hint about two different periods of a rate');

  it('passes over a limit turned round that is written with a sign', () => {
    assert.deepEqual(found('Call us if your temperature is >38°C.', 'es', 'Llámenos si su temperatura es <38 °C.'), []);
    assert.deepEqual(found('Children aged ≥5 years', 'en', 'Children aged ≤5 years'), []);
    assert.deepEqual(found('Call us if your temperature is above 38°C.', 'en', 'Call us if your temperature is <38°C.'), []);
    assert.deepEqual(
      found('Call us if your temperature is above 38°C.', 'es', 'Llámenos si su temperatura es inferior a 38 °C.'),
      ['strong number changed above 38 > inferior a 38 (limit-differs)'],
    );
  });

  it.todo('reads <, >, ≤ and ≥ before a figure as limits');

  it("passes over 'half' that became 'one', and the reverse", () => {
    assert.deepEqual(found('Take half a tablet at bedtime.', 'es', 'Tome un comprimido al acostarse.'), []);
    assert.deepEqual(found('Take half a tablet at bedtime.', 'en', 'Take one tablet at bedtime.'), []);
    assert.deepEqual(found('Take one tablet at bedtime.', 'en', 'Take half a tablet at bedtime.'), []);
    assert.deepEqual(found('Take half a tablet at bedtime.', 'en', 'Take two tablets at bedtime.'), ['strong number changed half > two']);
    // Outside English, no word for 'half' is known.
    assert.deepEqual(found('Take two tablets at bedtime.', 'es', 'Tome medio comprimido al acostarse.'), []);
    // 'One' and 'two' are compared where the words of a language for them are known.
    assert.deepEqual(found('Take one tablet at bedtime.', 'es', 'Tome dos comprimidos al acostarse.'), ['weak number changed one > dos']);
    assert.deepEqual(found('Take one tablet at bedtime.', 'de', 'Nehmen Sie zwei Tabletten vor dem Schlafen.'), []);
    assert.deepEqual(found('Take two tablets at bedtime.', 'hi', 'सोते समय एक गोली लें।'), ['weak number changed two > एक']);
    assert.deepEqual(found('Take half a tablet at bedtime.', 'hi', 'सोते समय दो गोलियाँ लें।'), []);
  });

  it.todo("compares 'half' with 'one'");

  it("reads a time with raised minutes ('14³⁰') as the hour alone", () => {
    assert.deepEqual(found('Come at 2.30pm.', 'pl', 'Prosimy przyjść o 14³⁰.'), ['strong time changed 2.30pm > 14']);
    assert.deepEqual(found('Come at 2pm.', 'pl', 'Prosimy przyjść o 14³⁰.'), []);
    assert.deepEqual(found('Come at 2.30pm.', 'pl', 'Prosimy przyjść o 14:30.'), []);
  });

  it.todo("reads '14³⁰' as '14:30'");
});
