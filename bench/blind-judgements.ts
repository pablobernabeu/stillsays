/**
 * The blind judgements of findings on correct text, made for version 0.2.0
 * and kept in bench/data/judgements-0.2.0.json, and those of the findings on
 * published GOV.UK leaflets, kept in bench/data/judgements-leaflets.json. A
 * judge who saw the two passages and the wording of each finding, but not the
 * rule behind it or any count, filed it as real, harmless or false, or as
 * unsure.
 *
 * A finding is matched to its judgement by what it says and where it stands,
 * not by its position in a list, so that a reading made again finds its own
 * judgements.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CheckId, Finding, LangCode, Strength } from '../src/engine/types.ts';
import { root } from '../scripts/models.ts';
import type { Reading } from './measure.ts';
import type { Layer } from './results.ts';

export type BlindVerdict = 'real' | 'harmless' | 'false' | 'unsure';

/** Where the page puts a finding: among the main findings, among the hints, or nowhere. */
export type ShownGroup = 'main' | 'hint' | 'off';

export const BLIND_VERDICTS: BlindVerdict[] = ['real', 'harmless', 'false', 'unsure'];

/** The texts of a finding as the judge saw them, with one sentence of context on each side. */
interface Passage {
  before: string;
  text: string;
  after: string;
}

export interface BlindJudgement {
  id: string;
  /** 'WMT24++', 'letters', 'heavier rewrites', 'light rewrites', 'FLORES-200 and NTREX-128' or 'leaflets'. */
  corpus: string;
  lang: LangCode;
  document: string;
  check: CheckId;
  change: Finding['change'];
  note?: Finding['note'];
  originalValue?: string;
  otherValue?: string;
  /** The reading in which the judged finding was drawn, and its strength there. */
  basis: Finding['basis'];
  strength: Strength;
  /** Every reading of the published counts in which the finding stands, with its strength there. */
  raisedIn: Partial<Record<Layer, Strength>>;
  /** Leaflets only: how the page would show the finding in each reading, under the display of public/evidence.json. */
  shownIn?: Partial<Record<Layer, ShownGroup>>;
  /**
   * Leaflets only: the check under which the published counts file the finding,
   * where it is not its own. In a language without names of months, a changed
   * day or year is counted under numbers.
   */
  countedAs?: CheckId;
  seen: { original: Passage; other: Passage; wording: string; shownAs: 'main' | 'hint' };
  verdict: BlindVerdict;
  reason: string;
}

/** Findings of a reading in a published count that have no judgement of their own. */
export interface Unjudged {
  corpus: string;
  lang: LangCode;
  layer: Layer;
  check: CheckId;
  strength: Strength;
  /** Leaflets only: how the page would show these findings. */
  shown?: ShownGroup;
  count: number;
}

export interface BlindFile {
  about: string;
  judge: { by: string; model: string; date: string; effort: string; blind: boolean; checkedByPerson: boolean };
  note: string;
  counts: Record<string, Record<BlindVerdict | 'total', number>>;
  unjudged: Unjudged[];
  /** Leaflets only: the pairs read in each reading and their English sentences, by the source of the pairs. */
  read?: Partial<Record<Layer, Record<string, { pairs: number; sentences: number }>>>;
  judgements: BlindJudgement[];
}

export const BLIND_FILE = resolve(root, 'bench/data/judgements-0.2.0.json');

export function blindFile(): BlindFile | undefined {
  return existsSync(BLIND_FILE) ? (JSON.parse(readFileSync(BLIND_FILE, 'utf8')) as BlindFile) : undefined;
}

export const LEAFLET_BLIND_FILE = resolve(root, 'bench/data/judgements-leaflets.json');

export function leafletBlindFile(): BlindFile | undefined {
  return existsSync(LEAFLET_BLIND_FILE) ? (JSON.parse(readFileSync(LEAFLET_BLIND_FILE, 'utf8')) as BlindFile) : undefined;
}

/** A finding as it is written to the flag files of a run and matched to a judgement. */
export interface Flag {
  document: string;
  check: CheckId;
  change: Finding['change'];
  strength: Strength;
  originalValue?: string | undefined;
  otherValue?: string | undefined;
  /** The passages that the engine put side by side, their segments joined by a space. */
  original: string;
  other: string;
}

export const signature = ({ document, check, change, originalValue, otherValue, original, other }: Omit<Flag, 'strength'>): string =>
  [document, check, change, originalValue ?? '', otherValue ?? '', original, other].join('|');

/** The findings of one reading, in the form of the flag files. */
export function flagsOf(document: string, { comparison }: Reading): Flag[] {
  return comparison.findings.map((finding) => {
    const pair = comparison.pairs[finding.pair]!;
    return {
      document, check: finding.check, change: finding.change, strength: finding.strength,
      originalValue: finding.originalValue, otherValue: finding.otherValue,
      original: pair.original.map((id) => comparison.original[id]!.text).join(' '),
      other: pair.other.map((id) => comparison.other[id]!.text).join(' '),
    };
  });
}

/**
 * Pairs each flag with a judgement of the same signature. A signature can
 * stand twice in a document, so each judgement is used once.
 */
export function matchFlags<T>(flags: readonly Flag[], judged: readonly T[], nameOf: (item: T) => string): { flag: Flag; judged: T | undefined }[] {
  const waiting = new Map<string, T[]>();
  for (const item of judged) {
    const name = nameOf(item);
    waiting.set(name, [...(waiting.get(name) ?? []), item]);
  }
  return flags.map((flag) => ({ flag, judged: waiting.get(signature(flag))?.shift() }));
}

/** The signature of a judged finding, from the passages that the judge saw. */
export const judgedSignature = (item: BlindJudgement): string =>
  signature({ ...item, original: item.seen.original.text, other: item.seen.other.text });
