/** Runs the engine on whole documents and counts what it caught and what it flagged for nothing. */

import { compare, segment } from '../src/engine/index.ts';
import type { BackTranslation, CheckId, CheckRun, Comparison, Finding, LangCode, Mode } from '../src/engine/types.ts';
import { unitsOfSegments, write, type PairedDocument } from './documents.ts';
import type { Planted, Side } from './plant.ts';

/** Turns the sentences of the other side into English, or is left out for the rules alone. */
export type ToEnglish = (sentence: string) => string;

export interface Setting {
  lang: LangCode;
  mode: Mode;
  toEnglish?: ToEnglish;
}

export interface Reading {
  comparison: Comparison;
  /** The units behind each segment, per side. */
  units: Record<Side, number[][]>;
}

/** Compares two texts as the page does: segments first, then the English version, then the checks. */
export function read(document: Pick<PairedDocument, 'original' | 'other'>, { lang, mode, toEnglish }: Setting): Reading {
  const [original, other] = [write(document.original, 'en'), write(document.other, lang)];
  const backTranslation: BackTranslation | undefined = toEnglish && {
    side: 'other',
    sentences: segment(other.input).map(({ text }) => toEnglish(text)),
  };
  const comparison = compare(original.input, other.input, { mode, ...(backTranslation ? { backTranslation } : {}) });
  return {
    comparison,
    units: { original: unitsOfSegments(original, comparison.original), other: unitsOfSegments(other, comparison.other) },
  };
}

/** The units on one side of the pair that a finding belongs to. */
function unitsBeside({ comparison, units }: Reading, finding: Finding, side: Side): number[] {
  return comparison.pairs[finding.pair]![side].flatMap((segment) => units[side][segment]!);
}

/** What tells a finding from another one in the same text, whatever its position. */
function nameOf(reading: Reading, finding: Finding): string {
  const places = (['original', 'other'] as const).map((side) => unitsBeside(reading, finding, side).join(','));
  return [finding.check, finding.change, finding.strength, finding.originalValue, finding.otherValue, ...places].join('|');
}

export interface Catch {
  caught: boolean;
  /** Caught by a strong finding, which the page lists first. */
  strong: boolean;
  /** Caught by a finding with the note that the kind of error expects, such as 'unit-differs'. */
  noted: boolean;
}

/**
 * An error is caught when a finding of the right check that the intact text
 * did not raise points to the changed sentence. `lost` holds the units of the
 * original whose partner was left out, when the two sides number their
 * sentences differently.
 */
export function judge(planted: Planted, intact: Reading, setting: Setting, lost = planted.units): Catch {
  const reading = read(planted, setting);
  const before = new Set(intact.comparison.findings.map((finding) => nameOf(intact, finding)));
  const dropped = planted.kind.passage !== undefined && planted.kind.passage !== 'sentence-added';
  const [side, wanted] = dropped ? (['original', lost] as const) : ([planted.side, planted.units] as const);
  const hits = reading.comparison.findings.filter(
    (finding) =>
      planted.kind.caughtBy.includes(finding.check) &&
      unitsBeside(reading, finding, side).some((unit) => wanted.includes(unit)) &&
      !before.has(nameOf(reading, finding)),
  );
  return {
    caught: hits.length > 0,
    strong: hits.some(({ strength }) => strength === 'strong'),
    noted: planted.kind.note !== undefined && hits.some(({ note }) => note === planted.kind.note),
  };
}

/** Findings of one check in intact text. All of them count, then the strong ones alone. */
export interface FalseFlags {
  flags: number;
  strongFlags: number;
  /** Sentences with at least one flag. */
  flagged: number;
  strongFlagged: number;
}

export interface IntactCount {
  documents: number;
  /** Sentences on the English side, as the engine cuts them. */
  sentences: number;
  checks: Partial<Record<CheckId, FalseFlags>>;
}

/**
 * The check that a finding is counted under. In a language without names of
 * months the engine still files a changed day or year under 'date', although
 * it reports that the date check did not run.
 */
const countedUnder = (finding: Finding, ran: ReadonlyMap<CheckId, unknown>): CheckId =>
  ran.has(finding.check) ? finding.check : 'number';

/** The sentence that a finding is counted under, on the side where it stands. */
const homeOf = ({ original, other }: Finding): string =>
  original[0] ? `original ${original[0].segment}` : `other ${other[0]?.segment}`;

export function countIntact(readings: readonly Reading[]): IntactCount {
  const count: IntactCount = { documents: readings.length, sentences: 0, checks: {} };
  for (const { comparison } of readings) {
    count.sentences += comparison.original.length;
    const homes = new Map<CheckId, { all: Set<string>; strong: Set<string> }>();
    for (const { check, ran } of comparison.checks) {
      if (!ran) continue;
      count.checks[check] ??= { flags: 0, strongFlags: 0, flagged: 0, strongFlagged: 0 };
      homes.set(check, { all: new Set(), strong: new Set() });
    }
    for (const finding of comparison.findings) {
      const check = countedUnder(finding, homes);
      const [flags, home] = [count.checks[check]!, homes.get(check)!];
      flags.flags++;
      home.all.add(homeOf(finding));
      if (finding.strength === 'strong') {
        flags.strongFlags++;
        home.strong.add(homeOf(finding));
      }
    }
    for (const [check, { all, strong }] of homes) {
      count.checks[check]!.flagged += all.size;
      count.checks[check]!.strongFlagged += strong.size;
    }
  }
  return count;
}

/** Share of pairs that hold the same sentence on both sides. */
export function pairedRight(readings: readonly Reading[]): { pairs: number; right: number } {
  const count = { pairs: 0, right: 0 };
  for (const { comparison, units } of readings) {
    for (const pair of comparison.pairs) {
      if (pair.original.length === 0 || pair.other.length === 0) continue;
      const [a, b] = [pair.original.flatMap((id) => units.original[id]!), pair.other.flatMap((id) => units.other[id]!)];
      count.pairs++;
      if (a.every((unit) => b.includes(unit)) || b.every((unit) => a.includes(unit))) count.right++;
    }
  }
  return count;
}

export const ranChecks = (checks: readonly CheckRun[]): CheckId[] => checks.filter(({ ran }) => ran).map(({ check }) => check);
