import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compare } from '../../src/engine/index.ts';
import type { Comparison, DocumentInput } from '../../src/engine/index.ts';
import { document } from './help.ts';
import { APPOINTMENT } from './letters.ts';

const shape = ({ pairs }: Comparison): string => pairs.map((pair) => `${pair.original.join('+')}:${pair.other.join('+')}`).join(' ');

function everySegmentOnce(comparison: Comparison): void {
  for (const side of ['original', 'other'] as const) {
    const used = comparison.pairs.flatMap((pair) => pair[side]).sort((a, b) => a - b);
    assert.deepEqual(used, comparison[side].map((segment) => segment.id));
  }
}

const english = `
You must reply by 5 May.
Send us the green form and a copy of your passport.
Our office in Leeds is closed on Mondays.
If you need an interpreter, call us before your visit.
`;
const lines = english.trim().split('\n');
const rewritten = (change: (lines: string[]) => string[]): Comparison =>
  compare(document('en', english), document('en', change([...lines]).join('\n')), { mode: 'rewrite' });

describe('pairing by shared words', () => {
  it('pairs equal documents one to one', () => {
    assert.equal(shape(rewritten((all) => all)), '0:0 1:1 2:2 3:3');
  });

  it('finds the sentence that was left out', () => {
    for (let gone = 0; gone < lines.length; gone += 1) {
      const result = rewritten((all) => all.filter((_, i) => i !== gone));
      everySegmentOnce(result);
      assert.deepEqual(result.pairs.filter((pair) => pair.other.length === 0).map((pair) => pair.original), [[gone]]);
      assert.equal(result.findings.length, 1);
      assert.equal(result.findings[0]!.check, 'passage');
      assert.equal(result.findings[0]!.change, 'missing');
    }
  });

  it('finds the sentence that was added', () => {
    const result = rewritten(([first, ...rest]) => [first!, 'Parking costs £4 a day.', ...rest]);
    assert.deepEqual(result.findings.map(({ check, change, strength }) => [check, change, strength]), [['passage', 'added', 'strong']]);
  });

  it('follows a sentence that was split and two that were joined', () => {
    const split = compare(
      document('en', 'Send us the green form and bring a copy of your passport to the desk.\nCall us soon.'),
      document('en', 'Send us the green form. Bring a copy of your passport to the desk.\nCall us soon.'),
      { mode: 'rewrite' },
    );
    assert.equal(shape(split), '0:0+1 1:2');
    assert.deepEqual(split.findings, []);
    const joined = compare(document('en', split.other.map((s) => s.text).join(' ')), document('en', split.original.map((s) => s.text).join(' ')), { mode: 'rewrite' });
    assert.equal(shape(joined), '0+1:0 2:1');
  });

  it('follows a sentence that moved within its paragraph', () => {
    const [first, second, third, fourth] = lines;
    const one = (parts: (string | undefined)[]): DocumentInput => document('en', parts.join(' '));
    const result = compare(one([first, second, third, fourth]), one([third, first, second, fourth]), { mode: 'rewrite' });
    everySegmentOnce(result);
    assert.deepEqual(result.findings, []);
  });

  it('pairs a heading that was worded anew', () => {
    const result = compare(
      document('en', '# Request for evidence\nSend your payslips by 5 May.'),
      document('en', '# We need to know what you earn\nPlease send your payslips by 5 May.'),
      { mode: 'rewrite' },
    );
    assert.equal(shape(result), '0:0 1:1');
  });
});

describe('pairing without English', () => {
  for (const lang of ['es', 'pl', 'ar', 'ur'] as const) {
    const [original, other] = [document('en', APPOINTMENT.en), document(lang, APPOINTMENT[lang])];

    it(`pairs the letter in ${lang} sentence by sentence`, () => {
      const result = compare(original, other, { mode: 'translation' });
      assert.equal(shape(result), result.original.map(({ id }) => `${id}:${id}`).join(' '));
    });

    it(`keeps its place in ${lang} when the last part is missing`, () => {
      const shorter = { ...other, blocks: other.blocks.slice(0, -2) };
      const result = compare(original, shorter, { mode: 'translation' });
      everySegmentOnce(result);
      assert.ok(result.pairs.every((pair) => pair.other.length === 0 || pair.original.join() === pair.other.join()));
      // The end of a document goes missing as a whole, so it is one finding and not three.
      const passages = result.findings.filter(({ check }) => check === 'passage');
      assert.deepEqual(passages.map(({ change, strength, original }) => [change, strength, original.length]), [['missing', 'strong', 3]]);
      assert.deepEqual(result.warnings, [{ kind: 'cut-off', side: 'other', lastPair: 13, missing: 3 }]);
    });
  }

  it('does not report a list that each language sorts in its own way', () => {
    const result = compare(
      document('en', '# Countries\n* Austria\n* Germany\n* Spain\n* Sweden\nCall us if your country is not listed.'),
      document('es', '# Países\n* Alemania\n* Austria\n* España\n* Suecia\nLlámenos si su país no figura en la lista.'),
      { mode: 'translation' },
    );
    everySegmentOnce(result);
    assert.deepEqual(result.findings, []);
  });
});

describe('one side empty', () => {
  const full = document('en', english);
  const empty: DocumentInput = { lang: 'es', blocks: [] };

  it('leaves every sentence without a partner', () => {
    const missing = compare(full, empty, { mode: 'translation' });
    everySegmentOnce(missing);
    assert.ok(missing.pairs.every((pair) => pair.other.length === 0));
    const added = compare(empty, full, { mode: 'rewrite' });
    everySegmentOnce(added);
    assert.ok(added.findings.every(({ check, change }) => check === 'passage' && change === 'added'));
  });

  it('accepts two empty documents and blank blocks', () => {
    const blank: DocumentInput = { lang: 'en', blocks: [{ kind: 'paragraph', text: ' ' }] };
    for (const mode of ['translation', 'rewrite'] as const) {
      assert.deepEqual(compare(blank, empty, { mode }).pairs, []);
      assert.deepEqual(compare(blank, empty, { mode }).findings, []);
    }
  });
});
