import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { compare } from '../../src/engine/index.ts';
import { across, alongMargin, between } from '../../src/app/thread-path.ts';
import { agreeingFacts } from '../../src/app/threads.ts';

const block = (text: string): { kind: 'heading'; text: string } => ({ kind: 'heading', text });

describe('facts that agree', () => {
  const texts = {
    original: 'Do not arrive before 9.30am on 14 May. Bring £20 or call 01632 960 147.',
    other: 'Llegue antes de las 9:30 del 14 de mayo. Traiga 20 libras o llame al 01632 960 174.',
  };
  const comparison = compare(
    { lang: 'en', blocks: [block(texts.original)] },
    { lang: 'es', blocks: [block(texts.other)] },
    { mode: 'translation' },
  );
  const links = agreeingFacts(comparison, { original: 'en', other: 'es' }).get(0)!;
  const words = links.map(({ original, other }) => [
    texts.original.slice(original.start, original.end),
    texts.other.slice(other.start, other.end),
  ]);

  test('are joined across notations', () => {
    assert.deepEqual(words, [['9.30am', '9:30'], ['14 May', '14 de mayo'], ['£20', '20 libras']]);
  });

  test('do not include a fact that has a finding of its own', () => {
    assert.ok(comparison.findings.some(({ originalValue }) => originalValue === '01632 960 147'));
    assert.ok(!words.flat().includes('01632 960 147'));
  });
});

describe('the course of a thread', () => {
  const options = { gutter: [100, 200] as [number, number], lanes: [0, 0] as [number, number] };

  test('a joined thread runs from one fact to the other', () => {
    const { paths, frays } = across('joined', { x: 40, y: 30 }, { x: 260, y: 60 }, options);
    assert.deepEqual(paths, ['M40 30H100C150 30 150 60 200 60H260']);
    assert.equal(frays.length, 0);
  });

  test('a broken thread leaves a gap between two frayed ends', () => {
    const { paths, frays } = across('broken', { x: 40, y: 30 }, { x: 260, y: 30 }, options);
    assert.equal(paths.length, 2);
    assert.ok(frays.length === 2 && frays[1]!.x - frays[0]!.x > 35);
  });

  test('a loose thread reaches nothing, from either side', () => {
    const [from] = across('loose', { x: 40, y: 30 }, undefined, options).frays;
    const [to] = across('loose', undefined, { x: 260, y: 30 }, options).frays;
    assert.ok(from!.x < 150 && to!.x > 150);
  });

  test('on a phone it runs down the margin', () => {
    const { paths } = alongMargin('joined', { x: 60, y: 40 }, { x: 90, y: 200 }, { x: 8, gap: [80, 120] });
    assert.equal(paths[0], 'M60 40H15Q8 40 8 47V193Q8 200 15 200H90');
    assert.equal(alongMargin('broken', { x: 60, y: 40 }, { x: 90, y: 200 }, { x: 8, gap: [80, 120] }).frays.length, 2);
  });

  test('in the opening view it runs down', () => {
    assert.equal(between('joined', { x: 10, y: 0 }, { x: 30, y: 100 }, 100).paths[0], 'M10 0C10 55 30 45 30 100');
    assert.ok(between('loose', { x: 10, y: 0 }, undefined, 100).frays[0]!.y < 100);
  });
});
