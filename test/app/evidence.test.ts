import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  displayOf, intactFor, judgedMain, parseEvidence, plainShare, rowsFor, tally, wholeInterval, wilson, type IntactEntry, type TestResults, type TestRow,
} from '../../src/app/evidence-data.ts';
import { fixtureEvidence } from './help.ts';

const row = (fields: Partial<TestRow> = {}): TestRow => ({
  mode: 'translation', lang: 'es', check: 'number', basis: 'rules', error: 'digit-changed', corpus: 'A',
  planted: 100, caught: 90, caughtStrong: 80, intactSentences: 1000, intactFlagged: 10, ...fields,
});

const withStatus = (status: Partial<TestResults['languages'][number]>): TestResults => ({
  ...parseEvidence({ rows: [] })!.evidence,
  languages: [{ lang: 'es', name: 'Spanish', nativeName: 'español', display: {}, weakDisplay: {}, ...status }],
});
const tested = withStatus({ display: { number: { rules: 'main' } } });

describe('the interval', () => {
  test('agrees with published values of the Wilson score', () => {
    // Newcombe (1998), table I: 81 of 263 gives 0.2553 to 0.3662, and 0 of 20 gives 0 to 0.1611.
    const wide = wilson(81, 263);
    assert.ok(Math.abs(wide.low - 0.2553) < 5e-5 && Math.abs(wide.high - 0.3662) < 5e-5);
    const none = wilson(0, 20);
    assert.ok(none.low === 0 && Math.abs(none.high - 0.1611) < 5e-5);
  });

  test('is everything when nothing was tested', () => {
    assert.deepEqual(wilson(0, 0), { low: 0, high: 1 });
  });

  test('is rounded outwards, as in the report', () => {
    assert.deepEqual(wholeInterval({ low: 0.6289, high: 0.7301 }), { low: 62, high: 74 });
    assert.deepEqual(wholeInterval({ low: 0, high: 1 }), { low: 0, high: 100 });
  });
});

describe('the results file', () => {
  test('a faulty row is left out and counted', () => {
    const { caughtStrong: _, ...incomplete } = row();
    const read = parseEvidence({ rows: [row(), { lang: 'es' }, row({ caught: 101 }), row({ caughtStrong: 91 }), incomplete, null] });
    assert.equal(read?.evidence.rows.length, 1);
    assert.equal(read?.dropped, 5);
  });

  test('anything that is not a results file is refused', () => {
    for (const value of [null, 'x', {}, { rows: 'x' }]) assert.equal(parseEvidence(value), undefined);
  });

  test('missing parts get the rule that is stated in the design', () => {
    const { evidence } = parseEvidence({ rows: [] })!;
    assert.deepEqual(evidence.releaseRule, { main: 1, hint: 3, sentences: 40 });
    assert.equal(displayOf(evidence, 'es', { check: 'number', basis: 'rules' }), undefined);
  });

  test('the test beside a chatbot is taken whole or not at all', () => {
    const { chatbotComparison } = fixtureEvidence() as TestResults;
    assert.equal(chatbotComparison?.results.length, 2);
    const [first, second] = chatbotComparison!.results;
    const read = (changed: object): unknown => parseEvidence({ rows: [], chatbotComparison: { ...chatbotComparison, ...changed } })?.evidence.chatbotComparison;
    assert.ok(read({}));
    assert.equal(read({ results: [first] }), undefined, 'one system alone is no comparison');
    assert.equal(read({ results: [first, { ...second, caught: 'many' }] }), undefined);
    assert.equal(read({ withError: undefined }), undefined);
    assert.equal(parseEvidence({ rows: [] })?.evidence.chatbotComparison, undefined);
    const noted = read({ results: [first, { ...second, note: 'second use' }] }) as TestResults['chatbotComparison'];
    assert.equal(noted?.results[1]?.note, 'second use');
    assert.equal(read({ results: [first, { ...second, note: 7 }] }), undefined);
  });

  test('a row says how often its texts had been read, or nothing in older files', () => {
    const read = parseEvidence({ rows: [row(), row({ use: 'untouched' }), { ...row(), use: 'often' }] });
    assert.deepEqual(read?.evidence.rows.map(({ use }) => use), [undefined, 'untouched']);
    assert.equal(read?.dropped, 1);
  });

  test('verdicts and the judge are read where they are whole', () => {
    const verdicts = { real: 1, harmless: 2, false: 3, unsure: 0, unjudged: 0 };
    const entry = { ...intactEntry(), verdicts: { strong: verdicts, weak: verdicts } };
    const { evidence } = parseEvidence({
      rows: [],
      intact: [entry, { ...entry, verdicts: { strong: verdicts, weak: { ...verdicts, real: -1 } } }, { ...entry, sentences: 'many' }],
      judge: { by: 'Claude Opus 5.5', date: '2026-12-17', model: 'claude-opus-5-5' },
    })!;
    assert.equal(evidence.intact?.length, 1);
    assert.deepEqual(evidence.judge, { by: 'Claude Opus 5.5', date: '2026-12-17' });
    assert.equal(parseEvidence({ rows: [], judge: { by: '' } })?.evidence.judge, undefined);
  });
});

function intactEntry(fields: Partial<IntactEntry> = {}): IntactEntry {
  return {
    mode: 'translation', lang: 'es', check: 'number', basis: 'rules', corpus: 'A', use: 'untouched', sentences: 400,
    findings: { all: 6, strong: 3 }, ...fields,
  };
}

describe('texts read once and texts read again', () => {
  const wanted = { mode: 'translation', lang: 'es', check: 'number', basis: 'rules' } as const;

  test('untouched texts stand for a check wherever it was tested on them', () => {
    const evidence = { ...tested, rows: [row({ corpus: 'old', use: 'second use' }), row({ corpus: 'new', use: 'untouched' })] };
    assert.deepEqual(rowsFor(evidence, wanted).map(({ corpus }) => corpus), ['new']);
    const again = { ...tested, rows: [row({ corpus: 'old', use: 'second use' })] };
    assert.deepEqual(rowsFor(again, wanted).map(({ corpus }) => corpus), ['old']);
  });

  test('the verdicts count the main findings of checks shown as main, and nothing when one entry was not judged', () => {
    const verdicts = (real: number) => ({ strong: { real, harmless: 1, false: 8, unsure: 0, unjudged: 0 }, weak: { real: 0, harmless: 0, false: 0, unsure: 0, unjudged: 0 } });
    const entries = [
      intactEntry({ verdicts: verdicts(1) }),
      intactEntry({ check: 'negation', verdicts: verdicts(2) }),
      intactEntry({ use: 'second use', verdicts: verdicts(5) }),
    ];
    const evidence: TestResults = { ...tested, intact: entries };
    assert.equal(intactFor(evidence, wanted).length, 1);
    // Negation is not shown as main in this language, so its findings are hints.
    assert.deepEqual(judgedMain(entries.slice(0, 2), evidence), { real: 1, harmless: 1, false: 8, unsure: 0, unjudged: 0 });
    assert.equal(judgedMain([...entries, intactEntry()], evidence), undefined);
    assert.equal(judgedMain([], evidence), undefined);
  });
});

describe('how a finding may appear', () => {
  test('weak findings can be left out while strong ones stay', () => {
    const evidence = withStatus({ display: { number: { rules: 'main' } }, weakDisplay: { number: { rules: 'off' } } });
    const finding = { check: 'number', basis: 'rules' } as const;
    assert.equal(displayOf(evidence, 'es', { ...finding, strength: 'strong' }), 'main');
    assert.equal(displayOf(evidence, 'es', { ...finding, strength: 'weak' }), 'off');
  });

  test('a date follows the figures where the months have no word list', () => {
    const date = { check: 'date', basis: 'rules' } as const;
    const figures = { number: { rules: 'main' } } as const;
    assert.equal(displayOf(withStatus({ display: figures }), 'es', date), 'main');
    assert.equal(displayOf(withStatus({ display: { ...figures, date: { rules: 'hint' } } }), 'es', date), 'hint');
    const weakOff = withStatus({ display: figures, weakDisplay: { number: { rules: 'off' } } });
    assert.equal(displayOf(weakOff, 'es', { ...date, strength: 'weak' }), 'off');
  });
});

describe('adding up rows', () => {
  test('planted errors add up, and the same sentences without an error count once', () => {
    const total = tally([row(), row({ error: 'digits-swapped', planted: 50, caught: 50 })], tested);
    assert.deepEqual([total.planted, total.caught], [150, 140]);
    assert.equal(total.falseFlags?.toFixed(2), '0.40');
  });

  test('two collections are weighed by their size', () => {
    const total = tally([row(), row({ corpus: 'B', intactSentences: 3000, intactFlagged: 0 })], tested);
    assert.equal(total.falseFlags?.toFixed(2), '0.10');
  });

  test('main findings are counted apart from hints', () => {
    const counted = row({ caught: 90, caughtStrong: 60, falseFlagsInDocuments: 20, falseFlagsInDocumentsStrong: 5 });
    const total = tally([counted], tested);
    assert.deepEqual([total.caught, total.caughtMain], [90, 60]);
    assert.deepEqual([total.falseFlags?.toFixed(2), total.falseMain?.toFixed(2)], ['0.80', '0.20']);
    const hintsOnly = tally([counted], withStatus({ display: { number: { rules: 'hint' } } }));
    assert.deepEqual([hintsOnly.caughtMain, hintsOnly.falseMain], [0, 0]);
    assert.equal(tally([counted, row()], tested).falseMain, undefined, 'one collection without a count');
  });

  test('rows are chosen by language, check and basis', () => {
    const evidence = fixtureEvidence();
    const rows = rowsFor(evidence, { mode: 'translation', lang: 'es', check: 'negation', basis: 'back-translation' });
    assert.ok(rows.length > 0 && rows.every(({ lang, basis }) => lang === 'es' && basis === 'back-translation'));
  });
});

test('simple fractions never make an error look rarer than it was', () => {
  assert.deepEqual(plainShare(0.25), { part: 1, of: 4 });
  assert.deepEqual(plainShare(0.6), { part: 3, of: 5 });
  assert.deepEqual(plainShare(1 / 47), { part: 1, of: 45 });
  assert.deepEqual(plainShare(24 / 300), { part: 1, of: 10 });
  for (const whole of [7, 8, 9, 10, 20, 50, 60]) assert.deepEqual(plainShare(1 / whole), { part: 1, of: whole });
});
