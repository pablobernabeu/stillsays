import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deflateRawSync, gzipSync } from 'node:zlib';
import { readTarGz, readZip } from '../../bench/archives.ts';
import { digitValue, unrelatedRows, type Row } from '../../bench/corpora.ts';
import { buildEvidence, summarise } from '../../bench/evidence.ts';
import { randomFrom } from '../../bench/random.ts';
import type { LanguageResult } from '../../bench/results.ts';
import { splitOf } from '../../bench/splits.ts';
import { displayOfStrong, displayOfWeak, perLetter, wilson } from '../../bench/statistics.ts';

const near = (value: number, expected: number): void => assert.ok(Math.abs(value - expected) < 0.0005, `${value} and ${expected}`);

describe('statistics', () => {
  it('gives the Wilson interval', () => {
    // Values from Newcombe (1998), Statistics in Medicine 17, table I, method 3.
    const cases: [number, number, number, number][] = [[81, 263, 0.2553, 0.3662], [15, 148, 0.0624, 0.1605], [0, 20, 0, 0.1611], [1, 29, 0.0061, 0.1718]];
    for (const [hits, all, low, high] of cases) {
      const found = wilson(hits, all);
      near(found[0], low);
      near(found[1], high);
    }
  });

  it('applies the release rule at its limits', () => {
    assert.equal(perLetter(25, 1000), 1);
    assert.equal(displayOfStrong(25, 1000), 'main');
    assert.equal(displayOfStrong(26, 1000), 'hint');
    assert.equal(displayOfStrong(76, 1000), 'off');
    assert.equal(displayOfWeak(1, 1000), 'hint');
    assert.equal(displayOfWeak(76, 1000), 'off');
    assert.equal(displayOfStrong(0, 0), 'off', 'nothing tested, nothing shown');
  });
});

describe('seeded choices', () => {
  it('repeats itself and covers the range', () => {
    const draw = (seed: string): number[] => {
      const random = randomFrom(seed);
      return Array.from({ length: 2000 }, () => random.below(10));
    };
    assert.deepEqual(draw('a'), draw('a'));
    assert.notDeepEqual(draw('a'), draw('b'));
    for (let value = 0; value < 10; value++) {
      const share = draw('a').filter((drawn) => drawn === value).length / 2000;
      assert.ok(share > 0.07 && share < 0.13, `${value} came up in ${share}`);
    }
    assert.equal(new Set(randomFrom('c').sample([1, 2, 3, 4, 5], 5)).size, 5);
  });
});

describe('corpora', () => {
  const row = (english: string, translation: string): Row => ({
    corpus: 'TICO-19', part: 'test', number: 1, document: 'x', english, translation,
  });

  it('reads digits of any script', () => {
    assert.deepEqual(['0', '9', '٣', '۷', '९', '৪', '꘩', '𝟡'].map(digitValue), [0, 9, 3, 7, 9, 4, 9, 9]);
  });

  it('leaves out rows that share neither length nor names', () => {
    const usual = Array.from({ length: 9 }, () => row('A sentence of some length here.', 'Una frase de cierta longitud.'));
    const slipped = row('Short one.', 'Una frase que no tiene nada que ver con la otra y que es mucho más larga.');
    const named = row('See WHO.', 'Consulte la página de la organización mundial de la salud, la WHO, en internet.');
    assert.deepEqual([...unrelatedRows([...usual, slipped, named])], [slipped]);
  });

  it('keeps the parts of the corpora apart', () => {
    const ntrex = (number: number): string | undefined => splitOf({ corpus: 'NTREX-128', part: '', number });
    assert.deepEqual([1, 900, 901, 979, 982, 1000, 1001].map(ntrex), ['development', 'development', 'final', undefined, undefined, 'final', 'seen']);
    assert.equal(splitOf({ corpus: 'TICO-19', part: 'dev', number: 1 }), 'development');
    assert.equal(splitOf({ corpus: 'FLORES-200', part: 'dev', number: 1 }), 'final');
  });
});

describe('archives', () => {
  const text = 'one line\n'.repeat(100);

  it('reads a tar archive', () => {
    const header = Buffer.alloc(512);
    header.write('./folder/file.txt');
    header.write(text.length.toString(8).padStart(11, '0'), 124);
    header.write('0', 156);
    const body = Buffer.alloc(Math.ceil(text.length / 512) * 512);
    body.write(text);
    const files = readTarGz(gzipSync(Buffer.concat([header, body, Buffer.alloc(1024)])));
    assert.deepEqual([...files.keys()], ['folder/file.txt']);
    assert.equal(Buffer.from(files.get('folder/file.txt')!()).toString(), text);
  });

  it('reads a zip archive and refuses anything else', () => {
    const packed = deflateRawSync(text);
    const name = Buffer.from('file.txt');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(text.length, 24);
    entry.writeUInt16LE(name.length, 28);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(1, 10);
    end.writeUInt32LE(local.length + name.length + packed.length, 16);
    const files = readZip(Buffer.concat([local, name, packed, entry, name, end]));
    assert.equal(Buffer.from(files.get('file.txt')!()).toString(), text);
    assert.throws(() => readZip(new Uint8Array(100)), /not a zip archive/);
  });
});

describe('published evidence', () => {
  const flags = { flags: 40, strongFlags: 4, flagged: 38, strongFlagged: 4 };
  const result: LanguageResult = {
    lang: 'gu', layer: 'rules', split: 'final', date: '2026-12-16', engine: 'x', checks: ['number', 'time'],
    intact: [{ corpus: 'A', documents: 5, sentences: 200, checks: { number: flags } }, { corpus: 'B', documents: 5, sentences: 200, checks: { number: flags } }],
    pairs: { pairs: 400, right: 400 },
    errors: [
      { error: 'digit-changed', check: 'number', side: 'other', corpus: 'A', planted: 80, caught: 78, strong: 70 },
      { error: 'digit-changed', check: 'number', side: 'other', corpus: 'B', planted: 40, caught: 40, strong: 30 },
      { error: 'hour-changed', check: 'time', side: 'original', corpus: 'A', planted: 9, caught: 9, strong: 9 },
    ],
  };
  const { languages, rows } = buildEvidence(summarise(result, 'translation'), '2026-12-16');

  it('adds the corpora up and leaves out weak findings that come too often', () => {
    const [digits, hours] = rows;
    // 72 weak flags in 400 sentences are 7.2 in a letter, so only the strong ones are shown and counted.
    assert.equal(languages[0]!.display.number?.rules, 'main');
    assert.equal(languages[0]!.weakDisplay.number?.rules, 'off');
    assert.equal(digits!.planted, 120);
    assert.equal(digits!.caught, 100);
    assert.equal(digits!.falseFlagsInDocuments, 8);
    assert.equal(digits!.intactSentences, 400);
    assert.equal(digits!.smallTest, false);
    assert.equal(hours!.smallTest, true);
  });

  it('carries what the page needs to know about the language', () => {
    assert.equal(languages[0]!.name, 'Gujarati');
    assert.ok(languages[0]!.modelBytes! > 1e7);
  });
});
