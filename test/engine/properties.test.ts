/** Statements that must hold for any text, tried on text put together at random. */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { compare, extractFacts, guessLanguage, lexiconLanguages, segment } from '../../src/engine/index.ts';
import type { BlockKind, CompareOptions, Comparison, DocumentInput } from '../../src/engine/index.ts';
import { APPOINTMENT, COUNCIL } from './letters.ts';

const LANGUAGES = [...lexiconLanguages().map(({ lang }) => lang), 'de', 'zh', 'xx'];
const KINDS: BlockKind[] = ['heading', 'paragraph', 'paragraph', 'paragraph', 'list-item', 'table-cell', 'footnote'];

const WORDS = [...Object.values(APPOINTMENT), ...Object.values(COUNCIL)].join(' ').split(/\s+/);
const FRAGMENTS = [
  '12', '1,234.50', '1.234,50', '1 234', '١٢٫٥٪', '१४ करोड़ २० लाख', '۵:۳۰', '５０', '½', '2½', '3-1', '38:17', '2,1968', '0', '1', '1.2.3.4', '99999999999999999999',
  '5.30pm', '17h30', '24:00', '31/12/2026', '2026-02-31', '4 May', 'May', 'march', 'XXI', '£', '$5', '20p', '1990s', "'90s", 'P45', '+44 20 7946 0958', '(020) 7946 0958',
  'https://example.org/a(b)/', 'www.', 'a@b.org', '@', 'http://', 'not', "don't", 'no. 5', 'or not', 'unless', 'must', 'half a million', 'two hundred and', 'не', 'لا', 'نہیں', 'না',
  '.', '...', '؟', '।', '۔', '\n', '\t', '‏', '­', '‍', '́', '👩‍⚕️', '\ud800', '"', ')', '(', '-', '*', '|', '\\', '[', '$&',
];

/** A repeatable source of chance, so that a failure can be looked into. */
function chance(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state * 48271) % 2147483647;
    return state % below;
  };
}

function randomDocument(pick: (below: number) => number): DocumentInput {
  const from = <T>(list: T[]): T => list[pick(list.length)]!;
  const text = (): string =>
    Array.from({ length: pick(30) }, () => (pick(3) === 0 ? from(FRAGMENTS) : from(WORDS))).join(pick(8) === 0 ? '' : ' ');
  return { lang: from(LANGUAGES), blocks: Array.from({ length: pick(9) }, () => ({ kind: from(KINDS), text: text() })) };
}

function checkSpans(result: Comparison): void {
  for (const finding of result.findings) {
    const pair = result.pairs[finding.pair]!;
    assert.ok(finding.original.length + finding.other.length > 0);
    for (const side of ['original', 'other'] as const) {
      const written = finding[side].map(({ segment: id, start, end }) => {
        assert.ok(pair[side].includes(id), 'the passage belongs to the pair');
        const { text } = result[side][id]!;
        assert.ok(start >= 0 && start < end && end <= text.length, 'the stretch lies inside the passage');
        return text.slice(start, end);
      });
      const value = side === 'original' ? finding.originalValue : finding.otherValue;
      const readings = [written[0], written.join(', '), written.join(' ')];
      if (value !== undefined) assert.ok(readings.includes(value), `'${value}' is not '${written.join("' or '")}'`);
    }
  }
}

const ROUNDS = 150;

it('a text compared with itself has no findings', () => {
  for (let seed = 1; seed <= ROUNDS; seed += 1) {
    const input = randomDocument(chance(seed));
    for (const mode of ['rewrite', 'translation'] as const) {
      assert.deepEqual(compare(input, input, { mode }).findings, [], `${mode}, seed ${seed}`);
    }
  }
});

it('every finding points at what it quotes, and every sentence is paired once', () => {
  let findings = 0;
  for (let seed = 1; seed <= ROUNDS; seed += 1) {
    const pick = chance(seed * 7919);
    const [original, other] = [randomDocument(pick), randomDocument(pick)];
    const sentences = segment(other).map(() => WORDS.slice(pick(WORDS.length)).slice(0, pick(12)).join(' '));
    const options: CompareOptions[] = [
      { mode: 'rewrite' }, { mode: 'translation' }, { mode: 'translation', backTranslation: { side: 'other', sentences } },
    ];
    for (const option of options) {
      const result = compare(original, other, option);
      checkSpans(result);
      findings += result.findings.length;
      for (const side of ['original', 'other'] as const) {
        const ids = result.pairs.flatMap((pair) => pair[side]).sort((a, b) => a - b);
        assert.deepEqual(ids, result[side].map(({ id }) => id));
      }
      assert.equal(new Set(result.findings.map(({ id }) => id)).size, result.findings.length);
    }
  }
  assert.ok(findings > ROUNDS);
});

it('no stretch of text is reported twice by one check', () => {
  for (let seed = 1; seed <= ROUNDS; seed += 1) {
    const pick = chance(seed * 104729);
    const result = compare(randomDocument(pick), randomDocument(pick), { mode: 'rewrite' });
    for (const side of ['original', 'other'] as const) {
      const seen = new Set<string>();
      for (const finding of result.findings) {
        for (const { segment: id, start, end } of finding[side]) {
          const key = `${finding.check} ${id} ${start} ${end}`;
          assert.ok(!seen.has(key), `seed ${seed}: ${key}`);
          seen.add(key);
        }
      }
    }
  }
});

it('facts and sentences reproduce the text that they came from', () => {
  for (let seed = 1; seed <= ROUNDS; seed += 1) {
    const input = randomDocument(chance(seed * 31));
    for (const { block, text } of segment(input)) {
      assert.ok(input.blocks[block]!.text.includes(text));
      let last = 0;
      for (const fact of extractFacts(text, input.lang)) {
        assert.equal(text.slice(fact.start, fact.end), fact.text);
        assert.ok(fact.text !== '' && fact.start >= last, 'facts come in reading order');
        last = fact.start;
      }
    }
    assert.doesNotThrow(() => guessLanguage(input.blocks.map(({ text }) => text).join(' ')));
  }
});

it('the order of the two documents only turns missing into added', () => {
  const turned = { changed: 'changed', missing: 'added', added: 'missing' };
  for (const lang of ['es', 'pl', 'ar', 'ur'] as const) {
    const blocks = (text: string): DocumentInput['blocks'] => text.trim().split('\n').map((line) => ({ kind: 'paragraph', text: line }));
    const english: DocumentInput = { lang: 'en', blocks: blocks(APPOINTMENT.en.replace('14 April', '15 April').replace('must not', 'must')) };
    const other: DocumentInput = { lang, blocks: blocks(APPOINTMENT[lang]) };
    const summary = ({ findings }: Comparison, turn: boolean): string[] =>
      findings.map(({ check, strength, change }) => `${check} ${strength} ${turn ? turned[change] : change}`).sort();
    assert.deepEqual(
      summary(compare(english, other, { mode: 'translation' }), false),
      summary(compare(other, english, { mode: 'translation' }), true),
    );
  }
});
