/**
 * Findings of the engine on rewrites that nobody has altered. A chatbot may
 * really have changed the meaning, and flagging such a change is right, so
 * findings judged to be real changes are not counted as needless.
 *
 * Two sets of judgements exist. bench/data/rewrite-judgements.json holds those
 * that Claude Opus 5.5, a language model, made of the light rewrites on 16
 * December 2026, knowing the rules of version 0.1.0. The blind judgements of
 * bench/data/judgements-0.2.0.json cover the findings of version 0.2.0 on both
 * the light and the heavier rewrites. A finding judged in the older file keeps
 * that judgement. No person has checked either set.
 *
 *   node bench/judgements.ts         list the findings on the light rewrites that have no judgement
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CheckId, Finding, Strength } from '../src/engine/types.ts';
import { root } from '../scripts/models.ts';
import { blindFile, judgedSignature, signature } from './blind-judgements.ts';
import { countIntact, read, type IntactCount, type Reading } from './measure.ts';
import { rewriteDocuments, type RewriteDocument } from './rewrites.ts';

export type Verdict =
  /** The rewrite says something else on a point that matters. */
  | 'real-change'
  /** The wording differs on the point flagged, and the meaning holds. */
  | 'harmless'
  /** The two texts agree on the point flagged. */
  | 'false-flag';

/** What a finding is about, without its position. */
export interface FlaggedPlace {
  passage: string;
  model: string;
  task: string;
  check: CheckId;
  change: Finding['change'];
  strength: Strength;
  originalValue: string;
  otherValue: string;
  /** The two passages that the engine put side by side. */
  original: string;
  rewrite: string;
}

export interface Judgement extends FlaggedPlace {
  verdict: Verdict;
  reason: string;
}

const file = resolve(root, 'bench/data/rewrite-judgements.json');

function placeOf({ passage, model, task }: RewriteDocument, { comparison }: Reading, finding: Finding): FlaggedPlace {
  const pair = comparison.pairs[finding.pair]!;
  return {
    passage, model, task,
    check: finding.check, change: finding.change, strength: finding.strength,
    originalValue: finding.originalValue ?? '', otherValue: finding.otherValue ?? '',
    original: pair.original.map((id) => comparison.original[id]!.text).join(' '),
    rewrite: pair.other.map((id) => comparison.other[id]!.text).join(' '),
  };
}

const nameOf = ({ passage, model, task, check, change, originalValue, otherValue, original, rewrite }: FlaggedPlace): string =>
  [passage, model, task, check, change, originalValue, otherValue, original, rewrite].join('|');

/** The light rewrites are in rewrites.json, the heavier ones in rewrites-plain.json. */
export type RewriteSet = 'rewrites.json' | 'rewrites-plain.json';

const BLIND_CORPUS: Record<RewriteSet, string> = { 'rewrites.json': 'light rewrites', 'rewrites-plain.json': 'heavier rewrites' };

function readFinal(file: RewriteSet = 'rewrites.json'): { document: RewriteDocument; reading: Reading }[] {
  return rewriteDocuments('final', file).map((document) => ({ document, reading: read(document, { lang: 'en', mode: 'rewrite' }) }));
}

/** The blind verdict on a finding, by what it says and where it stands. Each judgement serves one finding. */
function blindVerdicts(file: RewriteSet): (document: RewriteDocument, place: FlaggedPlace) => string | undefined {
  const waiting = new Map<string, string[]>();
  for (const judged of blindFile()?.judgements.filter(({ corpus }) => corpus === BLIND_CORPUS[file]) ?? []) {
    const name = judgedSignature(judged);
    waiting.set(name, [...(waiting.get(name) ?? []), judged.verdict]);
  }
  return (document, { check, change, originalValue, otherValue, original, rewrite }) =>
    waiting.get(signature({ document: document.name, check, change, originalValue, otherValue, original, other: rewrite }))?.shift();
}

export function savedJudgements(): Judgement[] {
  if (!existsSync(file)) return [];
  return (JSON.parse(readFileSync(file, 'utf8')) as { judgements: Judgement[] }).judgements;
}

/**
 * Each document with its reading and, for each finding, whether it was judged
 * a real change: by the older file where it has a judgement, or else by the
 * blind one. Undefined where neither judged it.
 */
function judged(file: RewriteSet): { document: RewriteDocument; reading: Reading; real: (boolean | undefined)[] }[] {
  const older = file === 'rewrites.json' ? new Map(savedJudgements().map((judgement) => [nameOf(judgement), judgement.verdict])) : new Map<string, Verdict>();
  const blind = blindVerdicts(file);
  return readFinal(file).map(({ document, reading }) => ({
    document, reading,
    real: reading.comparison.findings.map((finding) => {
      const place = placeOf(document, reading, finding);
      const before = older.get(nameOf(place));
      const after = blind(document, place);
      return before !== undefined ? before === 'real-change' : after === undefined ? undefined : after === 'real';
    }),
  }));
}

export function findingsWithoutJudgement(file: RewriteSet = 'rewrites.json'): FlaggedPlace[] {
  return judged(file).flatMap(({ document, reading, real }) =>
    reading.comparison.findings.filter((_, index) => real[index] === undefined).map((finding) => placeOf(document, reading, finding)),
  );
}

/** The intact count with the real changes of meaning taken out, since flagging those is right. */
export function countNeedless(file: RewriteSet = 'rewrites.json'): IntactCount {
  const readings = judged(file).map(({ reading, real }): Reading => {
    const findings = reading.comparison.findings.filter((_, index) => real[index] !== true);
    return { ...reading, comparison: { ...reading.comparison, findings } };
  });
  return countIntact(readings);
}

if (import.meta.main) {
  console.log(JSON.stringify(findingsWithoutJudgement(), null, 1));
}
