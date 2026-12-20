import assert from 'node:assert/strict';
import { it } from 'node:test';
import { compare } from '../../src/engine/index.ts';
import type { DocumentInput } from '../../src/engine/index.ts';
import { APPOINTMENT, COUNCIL } from './letters.ts';

/** Well above the second that is aimed at, since the first run also compiles the word lists. */
const PATIENCE = 4000;

/** Counts processor time, so that a busy machine does not fail the test. */
function within(milliseconds: number, work: () => void): void {
  const start = process.cpuUsage();
  work();
  const { user, system } = process.cpuUsage(start);
  const taken = (user + system) / 1000;
  assert.ok(taken < milliseconds, `took ${Math.round(taken)} ms`);
}

/** Many copies of a letter, each with its own numbers so that no two sentences are equal. */
function long(lang: string, letter: string, sentences: number): DocumentInput {
  const lines = letter.trim().split('\n');
  const blocks = Array.from({ length: Math.ceil(sentences / 17) }, (_, copy) =>
    lines.map((text) => ({ kind: 'paragraph' as const, text: `${text.replace(/^[#*] /, '')} (${copy + 100})` })),
  ).flat();
  return { lang, blocks };
}

it('compares 300 sentences quickly', () => {
  const english = long('en', APPOINTMENT.en, 300);
  const spanish = long('es', APPOINTMENT.es, 300);
  within(PATIENCE, () => assert.ok(compare(english, spanish, { mode: 'translation' }).original.length >= 300));
  within(PATIENCE, () => assert.ok(compare(long('en', COUNCIL.formal, 300), long('en', COUNCIL.plain, 300), { mode: 'rewrite' }).pairs.length > 0));
});

it('copes with a very long paragraph and with a page of figures', () => {
  const paragraph = (text: string): DocumentInput => ({ lang: 'en', blocks: [{ kind: 'paragraph', text }] });
  const texts = [
    COUNCIL.formal.replaceAll('\n', ' ').repeat(40),
    'and so on '.repeat(10_000),
    Array.from({ length: 5000 }, (_, i) => i * 7).join(' '),
    'not '.repeat(5000),
    '1'.repeat(20_000),
    `www.${'a.'.repeat(10_000)}`,
    `${'('.repeat(10_000)}5)`,
    `0${' 1'.repeat(10_000)}`,
  ];
  for (const text of texts) within(2 * PATIENCE, () => assert.deepEqual(compare(paragraph(text), paragraph(text), { mode: 'rewrite' }).findings, []));
});
