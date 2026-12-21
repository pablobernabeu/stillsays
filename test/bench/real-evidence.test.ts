import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { bioItems, figureDiffers, figures, involvesNegation, involvesNumberOrDate, overlaps, raisedDotPieces, severityOf, wmtItems } from '../../bench/annotation-data.ts';
import { rowOf } from '../../bench/annotations.ts';
import { BLIND_VERDICTS, type BlindFile } from '../../bench/blind-judgements.ts';
import type { WmtSegment } from '../../bench/corpora.ts';
import { engineChecksum } from '../../bench/results.ts';
import { root } from '../../scripts/models.ts';

const load = <T>(path: string): T => JSON.parse(readFileSync(resolve(root, path), 'utf8')) as T;

type Pair = [number, number];

describe('marked translations', () => {
  // The WMT24 file names its categories in lower case, without the branch of MQM: 'mistranslation', 'punctuation'.
  const header = 'system\tdomain\tdoc\tdocSegId\tglobalSegId\trater\tsource\ttarget\tcategory\tseverity';

  it('reads the WMT24 MQM file, with one item to each system and segment', () => {
    const tsv = [
      header,
      'sysA\tnews\ttest-en-news_1\t0\t7\tr1\tCall us on 0300 123.\tLlámenos al <v>0300 124</v>.\tmistranslation\tMajor',
      'sysA\tnews\ttest-en-news_1\t0\t7\tr1\tCall us on 0300 123.\tLlámenos al 0300 124.\tpunctuation\tMinor',
      'refA\tnews\ttest-en-news_1\t0\t7\tr2\tCall us on 0300 123.\tLlámenos al 0300 123.\tNo-error\tNo-error',
      'sysA\tcanary\tcanary\t0\t0\tr1\tx\ty\tNo-error\tNo-error',
    ].join('\n');
    const { rows, items, errors, unmarked } = wmtItems(tsv);
    assert.equal(rows, 3, 'the canary row is not counted');
    assert.equal(items.length, 2);
    assert.equal(errors, 2);
    assert.equal(unmarked, 1);
    const system = items.find(({ system }) => system === 'sysA');
    assert.equal(system?.target, 'Llámenos al 0300 124.');
    assert.equal(system?.domain, 'news');
    const [major, minor] = system?.errors ?? [];
    assert.equal(major?.text, '0300 124');
    assert.equal(major?.side, 'target');
    assert.equal(major?.severity, 'major');
    assert.deepEqual([major?.accuracy, minor?.accuracy], [true, false]);
    assert.equal(items.find(({ system }) => system === 'refA')?.human, true);
  });

  it('refuses a severity that neither release uses', () => {
    const tsv = [header, 'sysA\tnews\ttest-en-news_1\t0\t7\tr1\tCall us.\tLlámenos.\tmistranslation\tSevere'].join('\n');
    assert.throws(() => wmtItems(tsv), /unknown severity 'Severe'/);
    assert.equal(severityOf('Critical', 'here'), 'critical');
  });

  it('places Bio-MQM errors by their indices, by a search, or not at all, and keeps one annotation of each segment', () => {
    const row = {
      DOC_ID: 'd1', SEG_ID: '1', source: 'Mortality fell by 13·4 per cent.', target: 'La mortalidad bajó un 13,4 por ciento.',
      source_errors: [],
      target_errors: [
        { term: '13,4', startIndex: 22, endIndex: 25, error_category: 'Accuracy', error_subcategory: 'Mistranslation', severity: 'Major' },
        { term: 'bajó', startIndex: 0, endIndex: 3, error_category: 'Fluency', error_subcategory: 'Grammar', severity: 'Minor' },
        { term: 'subió', startIndex: 3, endIndex: 7, error_category: 'Accuracy', error_subcategory: 'Omission', severity: 'Critical' },
      ],
    };
    const files = [
      { pair: 'en2es', name: 'sysB.json', text: JSON.stringify([row, row]) },
      { pair: 'en2es', name: 'reference_r1.json', text: JSON.stringify([row]) },
    ];
    const { items, errors, secondAnnotations, placed } = bioItems(files);
    assert.equal(items.length, 1, 'the earlier reference and the second annotation are left out');
    assert.equal(secondAnnotations, 1);
    assert.equal(errors, 3);
    assert.deepEqual(placed, { index: 1, search: 1, none: 1 });
    const [first, second, third] = items[0]?.errors ?? [];
    assert.deepEqual([first?.start, first?.end, first?.accuracy], [22, 26, true]);
    assert.deepEqual([second?.start, second?.placed, second?.accuracy], [14, 'search', false]);
    assert.deepEqual([third?.placed, third?.omission, third?.severity], ['none', true, 'critical']);
  });

  it('tells errors about a figure, a date or a negation by word lists of their own', () => {
    assert.ok(involvesNumberOrDate('13,4 %', 'es'));
    assert.ok(involvesNumberOrDate('el doble', 'es'));
    assert.ok(involvesNumberOrDate('en marzo', 'es'));
    assert.ok(!involvesNumberOrDate('the patients', 'en'));
    assert.ok(!involvesNumberOrDate('&#39;', 'en'), 'a character reference holds no figure');
    assert.ok(!involvesNumberOrDate('uno dos tres cuatro cinco seis siete ocho nueve diez once', 'es'), 'a marked stretch over ten words is about a passage');
    assert.ok(involvesNegation('no se recomienda', 'es'));
    assert.ok(!involvesNegation('nota', 'es'));
    assert.deepEqual(figures('6.000, 6,000 y 6 000 casos en 2024'), ['6000', '6000', '6000', '2024']);
    assert.deepEqual(figures('٣٥ and ١٢'), ['٣٥', '١٢'], 'digits outside ASCII are kept');
    assert.ok(figureDiffers('٣', 'بعد ٤ أيام'));
    assert.ok(figureDiffers('0300 124', 'Call us on 0300 123.'));
    assert.ok(!figureDiffers('6.000', 'about 6,000 people'));
    assert.ok(overlaps({ start: 2, end: 5 }, { start: 4, end: 9 }));
    assert.ok(overlaps({ start: 2, end: 5 }, { start: 5, end: 5 }) === false);
    assert.ok(overlaps({ start: 2, end: 5 }, { start: 4, end: 4 }), 'a point of omission counts where it touches');
    assert.ok(!overlaps({ start: 2, end: 5 }, { start: null, end: null }));
    assert.deepEqual([...raisedDotPieces('Mortality fell by 13·4 per cent, from 2·05 to 1·8.')], ['13', '4', '2', '05', '1', '8']);
    assert.equal(raisedDotPieces('Mortality fell by 13.4 per cent.').size, 0);
  });

  it('finds the WMT24++ row of a judged finding, and refuses one that two rows could hold', () => {
    const row = (source: string, target: string): WmtSegment =>
      ({ domain: 'news', document_id: 'd', segment_id: 1, is_bad_source: false, source, target, original_target: target });
    const rows = [row('Call us on 0300 123.', 'Llámenos al 0300 123.'), row('Thank you.  Call us today.', 'Gracias.\nLlámenos hoy.')];
    const seen = (original: string, other: string) => ({ original: { text: original }, other: { text: other } });
    assert.equal(rowOf(seen('Call us today.', 'Gracias. Llámenos hoy.'), rows), rows[1], 'spaces are folded');
    assert.equal(rowOf(seen('', 'Llámenos al 0300 123.'), rows), rows[0]);
    assert.equal(rowOf(seen('Goodbye.', ''), rows), undefined);
    assert.throws(() => rowOf(seen('Call us', ''), rows), /stands in 2 rows/);
  });
});

describe('published results on real translations', () => {
  const evidence = load<{
    engineVersion: string;
    leaflets: {
      untouched: { layer: string; sentences: number; findings: number; shown: Record<string, number>; verdicts: Record<string, Record<string, number>> }[];
      planting: { layer: string; planted: number; caught: number; caughtStrong: number; byKind: { planted: number; caught: number; strong: number }[] }[];
      judge: { counts: Record<string, number>; checkedByPerson: boolean };
    };
    annotations: { engineVersion: string; wmt: { findings: { all: number; main: number; hint: number; mainOnAccuracyError: Pair } } };
    corpusErrors: { counts: Record<string, number>; items: unknown[] };
  }>('public/evidence.json');

  it('come from the frozen checks', () => {
    assert.equal(evidence.engineVersion, '0.2.0');
    assert.equal(evidence.annotations.engineVersion, '0.2.0');
    for (const path of ['bench/data/results-annotations.json', 'bench/data/results-leaflets.json']) {
      const { engine, version } = load<{ engine: string; version: string }>(path);
      assert.equal(engine, engineChecksum(), path);
      assert.equal(version, '0.2.0', path);
    }
  });

  it('judge every finding on the untouched leaflets once, blind and unchecked by a person', () => {
    const file = load<BlindFile & { judge: { model: string; checkedByPerson: boolean } }>('bench/data/judgements-leaflets.json');
    assert.equal(file.judge.model, 'claude-opus-5-5');
    assert.equal(file.judge.checkedByPerson, false);
    assert.deepEqual(file.unjudged, []);
    assert.equal(file.judgements.length, 440);
    assert.equal(new Set(file.judgements.map(({ id }) => id)).size, 440);
    for (const judged of file.judgements) {
      assert.ok(BLIND_VERDICTS.includes(judged.verdict), judged.id);
      assert.ok(judged.reason.length > 0, judged.id);
      for (const layer of Object.keys(judged.raisedIn)) assert.ok(judged.shownIn?.[layer as keyof typeof judged.shownIn], `${judged.id} ${layer}`);
    }
    const tally = Object.fromEntries(BLIND_VERDICTS.map((verdict) => [verdict, file.judgements.filter((judged) => judged.verdict === verdict).length]));
    assert.deepEqual({ ...tally, total: 440 }, evidence.leaflets.judge.counts);
    assert.equal(evidence.leaflets.judge.checkedByPerson, false);
  });

  it('add up within each reading of the leaflets', () => {
    for (const reading of evidence.leaflets.untouched) {
      const shown = Object.values(reading.shown).reduce((sum, count) => sum + count, 0);
      assert.ok(shown <= reading.findings, reading.layer);
      for (const [group, verdicts] of Object.entries(reading.verdicts)) {
        assert.equal(Object.values(verdicts).reduce((sum, count) => sum + count, 0), reading.shown[group], `${reading.layer} ${group}`);
      }
    }
    for (const reading of evidence.leaflets.planting) {
      assert.equal(reading.byKind.reduce((sum, kind) => sum + kind.planted, 0), reading.planted, reading.layer);
      assert.equal(reading.byKind.reduce((sum, kind) => sum + kind.caught, 0), reading.caught, reading.layer);
      for (const kind of reading.byKind) assert.ok(kind.strong <= kind.caught && kind.caught <= kind.planted, reading.layer);
    }
  });

  it('keep the annotated translations as counts that add up', () => {
    const { all, main, hint, mainOnAccuracyError: [on, of] } = evidence.annotations.wmt.findings;
    assert.equal(main + hint, all);
    assert.equal(of, main);
    assert.ok(on <= of);
  });

  it('say which FLORES-200 mistakes stand in FLORES+', () => {
    const { counts, items } = evidence.corpusErrors;
    assert.equal(items.length, 10);
    assert.equal(counts['unchanged'], 9);
    assert.equal(counts['unchanged, visible in digits or a code'], 6);
    assert.equal(counts['corrected in FLORES+ before these checks read FLORES-200'], 1);
  });
});
