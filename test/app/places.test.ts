import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Finding } from '../../src/engine/types.ts';
import { confirm, inOrder, leavesOut, placesOf, tallyOf, toAsk, type Place, type Review } from '../../src/app/places.ts';
import { comparison, finding, place } from './help.ts';

describe('which findings are main ones', () => {
  const strong = finding({ pair: 1 });
  const weak = finding({ id: 'number-2', strength: 'weak', pair: 0, original: [] });

  test('strong ones are, weak ones are hints and come last', () => {
    const places = placesOf(comparison([weak, strong]), new Map(), () => 'main');
    assert.deepEqual(places.map(({ group }) => group), ['main', 'hint']);
    assert.equal(places[0]?.finding, strong);
  });

  test('a check that raises too many false flags gives hints only, and so does one that was never tested', () => {
    for (const shown of ['hint', 'untested'] as const) {
      assert.deepEqual(placesOf(comparison([strong]), new Map(), () => shown).map(({ group }) => group), ['hint'], shown);
    }
  });

  test('a check that is switched off gives none', () => {
    assert.equal(placesOf(comparison([strong]), new Map(), () => 'off').length, 0);
  });

  test('what the release rule keeps out is noticed, and nothing else is', () => {
    const hintsOff = ({ strength }: Finding) => (strength === 'weak' ? 'off' : 'main');
    assert.equal(placesOf(comparison([weak, strong]), new Map(), hintsOff).length, 1);
    assert.equal(leavesOut(comparison([weak, strong]), hintsOff, []), true);
    assert.equal(leavesOut(comparison([strong]), hintsOff, []), false);
    for (const shown of ['main', 'hint', 'untested', 'unknown'] as const) assert.equal(leavesOut(comparison([weak, strong]), () => shown, []), false, shown);
  });

  test('a finding that stays in the list because of a mark is not left out', () => {
    const marked = placesOf(comparison([weak]), new Map(), () => 'hint');
    assert.equal(leavesOut(comparison([weak]), () => 'off', marked), false);
  });

  test('a check keeps its place when the test results could not be loaded', () => {
    assert.equal(placesOf(comparison([strong]), new Map(), () => 'unknown')[0]?.group, 'main');
  });
});

describe('the order of the list', () => {
  test('negatives lead the hints, and bare numbers such as those of clauses come last', () => {
    const clause = place({ change: 'missing', originalValue: '1.1' }, 'hint', 0);
    const amount = place({ change: 'added', otherValue: '£1,090' }, 'hint', 1);
    const date = place({ check: 'date', originalValue: '5 May' }, 'hint', 2);
    const lostNot = place({ check: 'negation', change: 'missing' }, 'hint', 3);
    const main = place({ originalValue: '28' }, 'main', 4);
    assert.deepEqual(inOrder([clause, amount, date, lostNot, main]), [main, lostNot, amount, date, clause]);
  });
});

describe('the list after the translation into English', () => {
  const lost: Partial<Finding> = { check: 'negation', change: 'missing', original: [{ segment: 0, start: 7, end: 10 }], other: [] };
  const always = (shown: 'main' | 'hint') => () => shown;

  test('a main finding stays one', () => {
    const before = place(lost);
    const weaker = { ...before, group: 'hint' as const };
    assert.equal(confirm([before], [weaker], always('hint'))[0]?.group, 'main');
    const later = place({ originalValue: '28' }, 'main', 5);
    assert.deepEqual(confirm([before, later], [later, weaker], always('main')).map(({ original }) => original[0]), [5, 0]);
  });

  test("a 'not' that the word list and the English both miss becomes a main finding, also if it is weak", () => {
    const byWords = place(lost, 'hint');
    const byEnglish = place({ ...lost, basis: 'back-translation', strength: 'weak', original: [{ segment: 0, start: 7, end: 18 }] }, 'hint');
    assert.equal(confirm([byWords], [byEnglish], always('main'))[0]?.group, 'main');
    // The tests did not allow main findings from the English in this language.
    assert.equal(confirm([byWords], [byEnglish], always('hint'))[0]?.group, 'hint');
    assert.equal(confirm([], [byEnglish], always('main'))[0]?.group, 'hint', 'found by the English alone');
    const elsewhere = place(lost, 'hint', 4);
    assert.equal(confirm([elsewhere], [byEnglish], always('main'))[0]?.group, 'hint', 'another passage');
  });

  test('a different number of negatives stays a hint', () => {
    const counts: Partial<Finding> = { ...lost, note: 'count-differs' };
    assert.equal(confirm([place(counts, 'hint')], [place(counts, 'hint')], always('main'))[0]?.group, 'hint');
  });
});

describe('what goes to the translator', () => {
  const [a, b, c] = [place({ originalValue: '1' }), place({ originalValue: '2' }), place({ originalValue: '3' }, 'hint')];

  test('leaves out only what is fine, and keeps hints without a mark apart', () => {
    const sheet = toAsk([a, b, c], new Map([[a.key, { verdict: 'fine', note: '' }]]));
    assert.deepEqual(sheet.asked, [{ place: b, number: 2 }], 'with the number that it has in the list');
    assert.deepEqual(sheet.lessCertain, [{ place: c, number: 3 }]);
    assert.equal(sheet.fine, 1);
  });

  test('a hint that the user marked or wrote about is a question like the others', () => {
    for (const review of [{ note: 'odd' }, { note: '', verdict: 'change' }] satisfies Review[]) {
      const sheet = toAsk([c], new Map([[c.key, review]]));
      assert.deepEqual([sheet.asked.length, sheet.lessCertain.length], [1, 0]);
    }
  });

  test('hints about a lost negative are counted apart', () => {
    const negative: Place = place({ check: 'negation' }, 'hint');
    assert.deepEqual(tallyOf([a, b, c, negative], false), { main: 2, hints: 2, negatives: 1, leftOut: false });
  });
});
