import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FIGURE, figureText, readFigure, romanValue, sameValue } from '../../src/engine/figures.ts';

function read(text: string, decimal: '.' | ',' | undefined, strict = false): { token: string; values: number[]; split: number[] } {
  FIGURE.lastIndex = 0;
  const token = FIGURE.exec(text)?.[0] ?? '';
  return { token, ...readFigure(token, decimal, strict) };
}

describe('marks for thousands and decimals', () => {
  const cases: [text: string, decimal: '.' | ',' | undefined, value: number][] = [
    ['1,234.50', '.', 1234.5],
    ['1.234,50', ',', 1234.5],
    ['1 234,50', ',', 1234.5],
    ['1 234,50', ',', 1234.5],
    ["1'234.50", undefined, 1234.5],
    ['1,23,45,678', '.', 12_345_678],
    ['1,23,456.75', '.', 123_456.75],
    ['1,234,567', undefined, 1_234_567],
    ['1.234.567', ',', 1_234_567],
    ['3,5', ',', 3.5],
    ['3.5', ',', 3.5],
    ['0.125', ',', 0.125],
    ['007', '.', 7],
  ];
  for (const [text, decimal, value] of cases) {
    it(`reads ${text} as ${value}`, () => {
      const { token, values } = read(text, decimal);
      assert.equal(token, text);
      assert.equal(values[0], value);
    });
  }

  it('keeps both readings of an ambiguous figure outside English', () => {
    assert.deepEqual(read('1.234', ',').values, [1234, 1.234]);
    assert.deepEqual(read('1,234', ',').values, [1.234, 1234]);
    assert.deepEqual(read('1,234', '.', true).values, [1234]);
    assert.deepEqual(read('1.234', '.', true).values, [1.234]);
  });

  it('reads a date without its space, a list and a version number as separate figures', () => {
    assert.deepEqual(read('2,1968', '.', true).split, [2, 1968]);
    assert.deepEqual(read('1,2,3', '.', true).split, [1, 2, 3]);
    assert.deepEqual(read('3.5.2', '.', true), { token: '3.5.2', values: [], split: [3, 5, 2] });
  });

  it('remembers that a space may separate two figures', () => {
    const { values, split } = read('12 345', ',');
    assert.deepEqual([values, split], [[12_345], [12, 345]]);
    assert.equal(read('12 34', ',').token, '12');
  });
});

it('reads Roman numerals and nothing that only looks like one', () => {
  for (const [text, value] of [['XXI', 21], ['IV', 4], ['XCIX', 99], ['CCC', 300]] as const) assert.equal(romanValue(text), value);
  for (const text of ['', 'IIII', 'VX', 'MIX', 'LL']) assert.equal(romanValue(text), undefined);
});

it('writes figures without rounding noise and compares them closely', () => {
  assert.equal(figureText(2.8 * 1e6), '2800000');
  assert.equal(figureText(0.1 + 0.2), '0.3');
  assert.ok(sameValue(2.8 * 1e6, 2_800_000));
  assert.ok(!sameValue(1_000_000, 1_000_001));
  assert.ok(!sameValue(9_434_765_919, 9_434_765_918));
});
