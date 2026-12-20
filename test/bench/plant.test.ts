import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Row } from '../../bench/corpora.ts';
import { groupRows, pairDocument, unitsOfSegments, write } from '../../bench/documents.ts';
import { countIntact, judge, pairedRight, read, type Setting } from '../../bench/measure.ts';
import { ADDED_UNIT, ERROR_KINDS, plant, spareSentences, withAddresses, type ErrorKind } from '../../bench/plant.ts';
import { segment } from '../../src/engine/index.ts';

/** A short letter in two languages, as rows of a corpus. */
const LETTER: [english: string, spanish: string][] = [
  ['Your appointment', 'Su cita'],
  ['Your appointment is on 14 May 2026 at 10:30.', 'Su cita es el 14 de mayo de 2026 a las 10:30.'],
  ['Please arrive 15 minutes early.', 'Llegue 15 minutos antes.'],
  ['You do not need to bring your passport.', 'No necesita traer su pasaporte.'],
  ['The visit costs £25.', 'La visita cuesta 25 libras.'],
  ['You can park behind the building.', 'Puede aparcar detrás del edificio.'],
  ['Call us if you are ill.', 'Llámenos si está enfermo.'],
  ['We keep your data for 6 years.', 'Guardamos sus datos durante 6 años.'],
];
const rows = LETTER.map(([english, translation], index): Row => ({
  corpus: 'NTREX-128', part: '', number: index + 1, document: 'letter', english, translation,
}));
const letter = pairDocument(rows, 'test');
const other = pairDocument(rows.map((row) => ({ ...row, translation: `${row.translation.replace(/\.$/, '')} también.` })), 'other');
const setting: Setting = { lang: 'es', mode: 'translation' };
const kindOf = (id: string): ErrorKind => ERROR_KINDS.find((kind) => kind.id === id)!;
const planter = { lang: 'es', spare: () => ['Esta frase no tiene pareja en la carta.'] };

describe('documents', () => {
  it('lays both sides out in the same paragraphs', () => {
    const shape = (side: typeof letter.original): number[][] => side.map(({ units }) => units.map(({ id }) => id));
    assert.deepEqual(shape(letter.original), shape(letter.other));
    assert.deepEqual(shape(letter.original).flat(), LETTER.map((_, index) => index));
    assert.deepEqual(letter.original[0]!.units.map(({ text }) => text), ['Your appointment'], 'a title stands alone');
    assert.ok(letter.original.every(({ units }) => units.length <= 4));
  });

  it('finds the rows again behind the sentences of the engine', () => {
    const written = write(letter.other, 'es');
    const units = unitsOfSegments(written, segment(written.input));
    assert.deepEqual(units, LETTER.map((_, index) => [index]));
  });

  it('cuts long articles and joins short ones of the same corpus', () => {
    const long = Array.from({ length: 95 }, (_, index): Row => ({ ...rows[0]!, number: index + 1 }));
    assert.deepEqual(groupRows(long).map((group) => group.length), [40, 40, 15]);
    const short = Array.from({ length: 90 }, (_, index): Row => ({ ...rows[0]!, corpus: 'FLORES-200', document: String(Math.floor(index / 3)) }));
    assert.deepEqual(groupRows(short).map((group) => group.length), [39, 39, 12]);
  });
});

describe('planted errors', () => {
  const intact = read(letter, setting);

  it('raises nothing on the intact letter and pairs every sentence', () => {
    assert.equal(intact.comparison.findings.length, 0);
    assert.deepEqual(pairedRight([intact]), { pairs: LETTER.length, right: LETTER.length });
    assert.equal(countIntact([intact]).checks.number?.flags, 0);
  });

  it('changes one sentence on one side only', () => {
    for (const kind of ERROR_KINDS.filter(({ edit, only }) => edit && !only)) {
      for (const side of kind.sides) {
        for (const error of plant(kind, side, [letter], planter, 20, 'test')) {
          const texts = (paragraphs: typeof letter.original): string[] => paragraphs.flatMap(({ units }) => units.map(({ text }) => text));
          const [before, after] = [texts(letter[side]), texts(error[side])];
          assert.equal(before.filter((text, at) => text !== after[at]).length, 1, kind.id);
          const untouched = side === 'original' ? 'other' : 'original';
          assert.deepEqual(error[untouched], letter[untouched]);
        }
      }
    }
  });

  it('is the same for the same seed', () => {
    const run = (seed: string): string[] => plant(kindOf('digit-changed'), 'other', [letter], planter, 3, seed).map(({ from, to }) => `${from} ${to}`);
    assert.deepEqual(run('a'), run('a'));
  });

  it('counts a catch in the right place only', () => {
    const [error] = plant(kindOf('digit-changed'), 'other', [letter], planter, 1, 'test');
    assert.deepEqual(judge(error!, intact, setting), { caught: true, strong: true, noted: false });
    const elsewhere = { ...error!, units: [(error!.units[0]! + 4) % LETTER.length] };
    assert.equal(judge(elsewhere, intact, setting).caught, false);
  });

  it('does not count a finding that the intact text raised already', () => {
    const [error] = plant(kindOf('digit-changed'), 'other', [letter], planter, 1, 'test');
    assert.equal(judge(error!, read(error!, setting), setting).caught, false);
  });

  it('drops and adds passages', () => {
    const count = (paragraphs: typeof letter.other): number => paragraphs.reduce((sum, { units }) => sum + units.length, 0);
    const [dropped] = plant(kindOf('sentence-dropped'), 'other', [letter], planter, 1, 'test');
    assert.equal(count(dropped!.other), LETTER.length - 1);
    const [added] = plant(kindOf('sentence-added'), 'other', [letter], planter, 1, 'test');
    assert.equal(count(added!.other), LETTER.length + 1);
    assert.deepEqual(added!.units, [ADDED_UNIT]);
    const spare = spareSentences([letter, { ...other, name: 'other' }], ({ name }) => name)(letter);
    assert.ok(spare.length > 0 && spare.every((text) => text.endsWith('también.')));
  });

  it('gives both sides the same addresses', () => {
    const addressed = withAddresses(letter, 'test');
    const reading = read(addressed, setting);
    assert.equal(reading.comparison.findings.length, 0);
    const [error] = [...plant(kindOf('link-changed'), 'other', [addressed], planter, 1, 'test'), ...plant(kindOf('email-changed'), 'other', [addressed], planter, 1, 'test')];
    assert.deepEqual(judge(error!, reading, setting), { caught: true, strong: true, noted: false });
  });

  it('uses the English version when there is one', () => {
    const english = new Map(LETTER.map(([text, translation]) => [translation, text]));
    const withEnglish: Setting = { ...setting, toEnglish: (text) => english.get(text) ?? 'You need to bring your passport.' };
    const before = read(letter, withEnglish);
    assert.equal(before.comparison.checks.find(({ check }) => check === 'negation')?.basis, 'back-translation');
    const [error] = plant(kindOf('negation-removed'), 'other', [letter], planter, 1, 'test');
    assert.deepEqual(judge(error!, before, withEnglish), { caught: true, strong: true, noted: false });
    const [dropped] = plant(kindOf('sentence-dropped'), 'other', [letter], planter, 1, 'test');
    assert.equal(judge(dropped!, before, withEnglish).caught, true);
  });
});
