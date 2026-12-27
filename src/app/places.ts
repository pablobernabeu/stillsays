/**
 * The places that the user is asked to look at, and what the user says about
 * them. A place is a finding together with the passages around it.
 */

import type { Comparison, Display, Finding, Span } from '../engine/types.ts';
import type { FactLink } from './threads.ts';

export type Verdict = 'fine' | 'change';

export interface Review {
  verdict?: Verdict;
  note: string;
}

export interface Place {
  /** The same for the same finding in two comparisons of the same texts. */
  key: string;
  finding: Finding;
  group: 'main' | 'hint';
  /** Segments of the passages shown, on each side. */
  original: number[];
  other: number[];
  /** Facts that agree in these passages, for the threads. */
  links: FactLink[];
  /** True when only the user's mark keeps the place in the list. */
  carried: boolean;
}

const spansKey = (spans: Span[]): string => spans.map(({ segment, start, end }) => `${segment}:${start}-${end}`).join();

export function placeKey({ check, original, other, originalValue, otherValue }: Finding): string {
  return JSON.stringify([check, spansKey(original), spansKey(other), originalValue ?? '', otherValue ?? '']);
}

/** How the published tests let a finding appear, or 'unknown' when their results could not be loaded. */
export type Shown = Display | 'untested' | 'unknown';

/**
 * The release rule in docs/DESIGN.md decides which checks may show main
 * findings in a language. Within those, a weak finding is still only a hint,
 * and so is everything in a language that was never tested.
 */
function groupOf(finding: Finding, shown: Shown): Place['group'] | undefined {
  if (shown === 'off') return undefined;
  return shown === 'hint' || shown === 'untested' || finding.strength === 'weak' ? 'hint' : 'main';
}

export function placesOf(
  comparison: Comparison,
  links: ReadonlyMap<number, FactLink[]>,
  shownAs: (finding: Finding) => Shown,
): Place[] {
  const places: Place[] = [];
  for (const finding of comparison.findings) {
    const group = groupOf(finding, shownAs(finding));
    const pair = comparison.pairs[finding.pair];
    if (!group || !pair) continue;
    places.push({
      key: placeKey(finding),
      finding,
      group,
      original: pair.original,
      other: pair.other,
      links: links.get(finding.pair) ?? [],
      carried: false,
    });
  }
  return inOrder(places);
}

/**
 * Whether the release rule keeps a finding of this comparison out of the
 * list, which the page then says. A place that the user marked stays in the
 * list whatever the rule says, so its finding is not left out.
 */
export function leavesOut({ findings }: Comparison, shownAs: (finding: Finding) => Shown, places: readonly Place[]): boolean {
  const listed = new Set(places.map(({ key }) => key));
  return findings.some((finding) => shownAs(finding) === 'off' && !listed.has(placeKey(finding)));
}

/**
 * A hint about a lost or added 'not'. Such hints stay in view, because the
 * error turns a sentence into its opposite.
 */
export const isDoubtfulNegative = ({ group, finding }: Place): boolean => group === 'hint' && finding.check === 'negation';

const MONEY_OR_SHARE = /[\p{Sc}%٪]/u;

/**
 * Main findings, then hints about negatives, then hints that can cost the
 * reader of the document something, and then the rest, such as the number of
 * a clause that the rewrite left out.
 */
function rank(place: Place): number {
  const { group, finding } = place;
  if (group === 'main') return 0;
  if (isDoubtfulNegative(place)) return 1;
  const serious = finding.check !== 'number' || MONEY_OR_SHARE.test(`${finding.originalValue ?? ''}${finding.otherValue ?? ''}`);
  return serious ? 2 : 3;
}

/** By weight, and within each weight as they stand in the document. */
export function inOrder(places: Place[]): Place[] {
  return [...places].sort((a, b) => rank(a) - rank(b));
}

/** True when one version has a negative here and the other has none. */
const isOneSided = ({ check, change, note }: Finding): boolean =>
  check === 'negation' && change !== 'changed' && note !== 'count-differs';

const shareSegments = (a: Place, b: Place): boolean =>
  a.original.some((id) => b.original.includes(id)) || a.other.some((id) => b.other.includes(id));

/**
 * The list after the translation into English, held against the list before
 * it. The English can make a finding look weaker, as 'free' does for a lost
 * 'not'. A finding that was a main one stays a main one. So does a negative
 * that the word list and the English both find on one side only, provided
 * that the tests let the English version give main findings.
 */
export function confirm(before: Place[], after: Place[], shownAs: (finding: Finding) => Shown): Place[] {
  const wereMain = new Set(before.filter(({ group }) => group === 'main').map(({ key }) => key));
  const doubted = before.filter(({ finding }) => isOneSided(finding));
  const agreed = (place: Place): boolean =>
    isOneSided(place.finding) &&
    shownAs(place.finding) === 'main' &&
    doubted.some((earlier) => earlier.finding.change === place.finding.change && shareSegments(earlier, place));
  return inOrder(after.map((place): Place => (wereMain.has(place.key) || agreed(place) ? { ...place, group: 'main' } : place)));
}

export const isMarked = (review: Review | undefined): boolean =>
  review !== undefined && (review.verdict !== undefined || review.note.trim() !== '');

export interface Tally {
  main: number;
  hints: number;
  /** Hints about a lost or added 'not'. */
  negatives: number;
  /** True when the release rule kept a finding out of the list. */
  leftOut: boolean;
}

export function tallyOf(places: Place[], leftOut: boolean): Tally {
  const main = places.filter(({ group }) => group === 'main');
  return {
    main: main.length,
    hints: places.length - main.length,
    negatives: places.filter(isDoubtfulNegative).length,
    leftOut,
  };
}

export interface Numbered {
  place: Place;
  /** Its number in the list on the page, so that the sheet and the page agree. */
  number: number;
}

/**
 * What goes to the translator or the author. Hints that the user said nothing
 * about go into a second part of their own, so that none is left out unseen.
 */
export function toAsk(
  places: Place[],
  reviews: ReadonlyMap<string, Review>,
): { asked: Numbered[]; lessCertain: Numbered[]; fine: number } {
  const open = places
    .map((place, index): Numbered => ({ place, number: index + 1 }))
    .filter(({ place }) => reviews.get(place.key)?.verdict !== 'fine');
  const isDoubt = ({ place }: Numbered): boolean => place.group === 'hint' && !isMarked(reviews.get(place.key));
  return {
    asked: open.filter((entry) => !isDoubt(entry)),
    lessCertain: open.filter(isDoubt),
    fine: places.length - open.length,
  };
}
