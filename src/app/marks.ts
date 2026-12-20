/**
 * Keeps the user's marks and notes when the texts are compared again. A place
 * has no name that survives an edit, so it is recognised by what it says: the
 * check, the values and the wording of its passages. A note that fits no
 * place any more is kept apart, because it is the user's own writing.
 */

import type { Comparison, Finding, Span } from '../engine/types.ts';
import { inOrder, isMarked, placeKey, type Place, type Review } from './places.ts';

type Side = 'original' | 'other';

/** A place as an earlier comparison had it, with its words, so that it needs no comparison to be read. */
export interface Kept {
  place: Place;
  review: Review;
  /** Text of each segment in `place.original` and `place.other`. */
  texts: Record<Side, string[]>;
  words: Record<Side, Set<string>>;
}

export function keep(places: Place[], reviews: ReadonlyMap<string, Review>, comparison: Comparison): Kept[] {
  const read = (place: Place, side: Side): string[] => place[side].map((id) => comparison[side][id]?.text ?? '');
  return places.map((place) => {
    const texts = { original: read(place, 'original'), other: read(place, 'other') };
    const words = { original: wordsOf(texts.original), other: wordsOf(texts.other) };
    return { place, review: reviews.get(place.key) ?? { note: '' }, texts, words };
  });
}

const wordsOf = (texts: string[]): Set<string> => new Set(texts.join(' ').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []);

/** How many of their words two passages share, from 0 to 1. */
function likeness(a: Set<string>, b: Set<string>): number {
  const size = a.size + b.size;
  return size === 0 ? 0 : (2 * [...a].filter((word) => b.has(word)).length) / size;
}

/** Enough for a sentence in which a few words were changed. */
const SAME_PASSAGE = 0.6;

const SIDES = ['original', 'other'] as const;

/** True when both findings point at the same words of an unchanged sentence. */
function pointsAtSameWords(before: Kept, after: Kept, side: Side): boolean {
  const textAt = ({ place, texts }: Kept, { segment }: Span): string | undefined => texts[side][place[side].indexOf(segment)];
  return before.place.finding[side].some((x) =>
    after.place.finding[side].some((y) => {
      const text = textAt(before, x);
      return text !== undefined && text === textAt(after, y) && x.start < y.end && y.start < x.end;
    }),
  );
}

const sameValues = (a: Finding, b: Finding): boolean =>
  a.change === b.change && a.originalValue === b.originalValue && a.otherValue === b.otherValue;

/** How well a new place answers to an earlier one, or 0 when it is another place. */
function match(before: Kept, after: Kept): number {
  const [old, now] = [before.place.finding, after.place.finding];
  if (old.check !== now.check) return 0;
  const same = sameValues(old, now);
  const pointed = SIDES.filter((side) => pointsAtSameWords(before, after, side)).length;
  if (pointed === 0 && !same) return 0;
  const alike = SIDES.map((side) => likeness(before.words[side], after.words[side]));
  if (pointed === 0 && Math.max(...alike) < SAME_PASSAGE) return 0;
  // Where a sentence stands twice, the nearer one is taken.
  const distance = Math.abs((old[SIDES[0]][0]?.segment ?? 0) - (now[SIDES[0]][0]?.segment ?? 0));
  return alike[0]! + alike[1]! + pointed + Number(same) + 1 / (10 + distance);
}

export interface Settled {
  places: Place[];
  reviews: Map<string, Review>;
  /** Earlier places with a note that belong nowhere in the new list. */
  loose: Kept[];
  /** Marks without a note whose passage has changed since. */
  dropped: number;
}

/**
 * Gives every mark and note to the place that it was made for. A marked place
 * that the checks no longer flag stays in the list as long as its passages
 * are still there.
 */
export function settle(before: Kept[], places: Place[], comparison: Comparison): Settled {
  const reviews = new Map<string, Review>();
  if (!before.some(({ review }) => isMarked(review))) return { places, reviews, loose: [], dropped: 0 };
  const now = keep(places, reviews, comparison);
  // Places without a mark take part too. Otherwise a note could move to a
  // neighbour that was in the list all along.
  const matches = before
    .flatMap((earlier) => now.map((later) => ({ earlier, later, weight: match(earlier, later) })))
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight);
  const [found, taken] = [new Set<Kept>(), new Set<Kept>()];
  for (const { earlier, later } of matches) {
    if (found.has(earlier) || taken.has(later)) continue;
    found.add(earlier);
    taken.add(later);
    if (isMarked(earlier.review)) reviews.set(later.place.key, earlier.review);
  }
  const carried: Place[] = [];
  const loose: Kept[] = [];
  let dropped = 0;
  for (const earlier of before) {
    if (found.has(earlier) || !isMarked(earlier.review)) continue;
    const place = carry(earlier, comparison);
    if (place && !reviews.has(place.key)) {
      reviews.set(place.key, earlier.review);
      carried.push(place);
    } else if (earlier.review.note.trim() !== '') loose.push(earlier);
    else dropped += 1;
  }
  const position = ({ original, other }: Place): number => Math.min(original[0] ?? Infinity, other[0] ?? Infinity);
  const all = carried.length === 0 ? places : inOrder([...places, ...carried].sort((a, b) => position(a) - position(b)));
  return { places: all, reviews, loose, dropped };
}

/** The same place in a new comparison of the same words, or nothing when they have changed. */
function carry({ place, texts }: Kept, comparison: Comparison): Place | undefined {
  const moved = new Map<string, number>();
  for (const side of SIDES) {
    for (const [index, id] of place[side].entries()) {
      const same = comparison[side].filter(({ text }) => text === texts[side][index]);
      if (same.length === 0) return undefined;
      const nearest = same.reduce((a, b) => (Math.abs(b.id - id) < Math.abs(a.id - id) ? b : a));
      moved.set(`${side}${id}`, nearest.id);
    }
  }
  const ids = (side: Side): number[] => place[side].map((id) => moved.get(`${side}${id}`) ?? id);
  const spans = (side: Side): Span[] =>
    place.finding[side].map((span) => ({ ...span, segment: moved.get(`${side}${span.segment}`) ?? span.segment }));
  const finding: Finding = { ...place.finding, original: spans('original'), other: spans('other') };
  return { ...place, key: placeKey(finding), finding, original: ids('original'), other: ids('other'), links: [], carried: true };
}
