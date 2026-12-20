/**
 * GOV.UK passages beside the rewrites that two language models, Claude Haiku
 * 5.5 and Claude Sonnet 5.5, made of them.
 * A rewrite has its own sentences, so the two sides are numbered apart.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { segment } from '../src/engine/index.ts';
import type { Block, DocumentInput } from '../src/engine/types.ts';
import { readText } from '../src/readers/index.ts';
import { root } from '../scripts/models.ts';
import type { PairedDocument, Paragraph } from './documents.ts';
import { passageSplit, type Split } from './splits.ts';

interface Passage {
  id: string;
  split: string;
  path: string;
  title: string;
  blocks: Block[];
}

interface RewriteRun {
  model: string;
  task: string;
  ids: string[];
  rewrites: { id: string; text: string }[];
}

export interface RewriteDocument extends PairedDocument {
  passage: string;
  model: string;
  task: string;
}

const dataFolder = resolve(root, 'bench/data');
const readJson = (name: string): unknown => JSON.parse(readFileSync(resolve(dataFolder, name), 'utf8'));

/** The sentences of the rewrite are numbered from here, so that no number stands for two things. */
const REWRITE_UNITS = 10_000;

export function paragraphsOf(input: DocumentInput, first: number): Paragraph[] {
  const paragraphs = input.blocks.map(({ kind }): Paragraph => ({ kind, units: [] }));
  for (const { id, block, text } of segment(input)) paragraphs[block]!.units.push({ id: first + id, text });
  return paragraphs.filter(({ units }) => units.length > 0);
}

/** `file` is rewrites.json for the light rewrites or rewrites-plain.json for the heavier ones. */
export function rewriteDocuments(split: Split, file = 'rewrites.json'): RewriteDocument[] {
  const { passages } = readJson('govuk-passages.json') as { passages: Passage[] };
  const { runs } = readJson(file) as { runs: RewriteRun[] };
  const wanted = new Map(passages.filter((passage) => passageSplit(passage.split) === split).map((passage) => [passage.id, passage]));
  return runs.flatMap(({ model, task, rewrites }) =>
    rewrites.flatMap(({ id, text }): RewriteDocument[] => {
      const passage = wanted.get(id);
      if (!passage) return [];
      return [{
        name: `${id} ${task} ${model}`,
        corpus: 'GOV.UK',
        passage: id,
        model,
        task,
        original: paragraphsOf({ lang: 'en', blocks: passage.blocks }, 0),
        // The page reads a pasted text in the same way.
        other: paragraphsOf(readText(text, 'en'), REWRITE_UNITS),
      }];
    }),
  );
}
