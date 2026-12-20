/** Findings about whole passages that have no counterpart, and warnings about the two documents. */
import type { Pair, Segment, Warning } from './types.ts';
import { oneSided, span } from './drafts.ts';
import type { Draft } from './drafts.ts';
import type { Mention, Reading } from './facts.ts';
import { editDistance, neighboursOf, opposite } from './matching.ts';
import type { Items, SideName } from './matching.ts';

type Sides<T> = Record<SideName, T>;

/** What the pairing of passages rested on. */
export type PassageBasis = 'shared-words' | 'back-translation' | 'layout';

/** Pairs around an unpaired passage in which its partner may hide when only layout is known. */
const SURROUNDINGS = 12;
/** Names and labels up to this length are looked for in the whole document, since each language sorts its own lists. */
const LABEL = 30;
/** Titles, table labels and sign-offs are often put quite differently: 'Yours sincerely' is 'Atentamente' in Spanish. */
const LABEL_WORDS = 4;

/** True for a short passage without a figure, a link or a negative, whose loss costs no fact. */
export function isBareLabel({ text }: Segment, { mentions, polarity }: Reading): boolean {
  if (text.length > LABEL && (text.match(/[\p{L}\p{M}\p{N}'’-]+/gu) ?? []).length > LABEL_WORDS) return false;
  return (polarity?.words.length ?? 0) === 0 && mentions.every((mention) => mention.atoms.length > 0 && !mention.firm);
}

/** True when a passage takes a figure, a date, a time or a link with it that the other side does not hold. */
function losesFigure(index: number, side: SideName, pairs: Pair[], items: Items[], readings: Sides<Reading[]>): boolean {
  if (items[index]![side].some((item) => item.atom.firm && item.state === 'open')) return true;
  const links = pairs[index]![side].flatMap((id) => readings[side][id]!.mentions.filter((mention) => mention.atoms.length === 0));
  const linked = new Set(links.length === 0 ? [] : readings[opposite(side)].flatMap(({ mentions }) => mentions.map((mention) => mention.value)));
  return links.some((link) => !linked.has(link.value));
}

/** True when a passage takes a negative or a duty with it that the pairs beside it do not hold either. */
function losesWord(index: number, side: SideName, pairs: Pair[], readings: Sides<Reading[]>): boolean {
  const away = opposite(side);
  const near = neighboursOf(index, pairs);
  const idsNear = (which: SideName): number[] => near.flatMap((at) => pairs[at]![which]);
  const [own, beside] = [pairs[index]![side], idsNear(away)];
  const read = (which: SideName, ids: number[]): Reading[] => ids.map((id) => readings[which][id]!);
  const negations = (which: SideName, ids: number[]): number =>
    read(which, ids).reduce((sum, { polarity }) => sum + (polarity?.words.length ?? 0), 0);
  if (negations(side, own) > 0 && negations(side, [...own, ...idsNear(side)]) > negations(away, beside)) return true;
  const told = new Set(read(away, beside).flatMap(({ duties }) => duties.map(({ fact }) => fact.value.replace('can', 'may'))));
  return read(side, own).some(({ duties }) => duties.some(({ fact }) => !told.has(fact.value.replace('can', 'may'))));
}

/** True when a side has an unpaired passage between the same two pairs. */
function hasRival(index: number, side: SideName, pairs: Pair[]): boolean {
  return [-1, 1].some((step) => {
    for (let at = index + step; pairs[at] && pairs[at]![opposite(side)].length * pairs[at]![side].length === 0; at += step) {
      if (pairs[at]![side].length > 0) return true;
    }
    return false;
  });
}

/** The end of a document that the other one does not have. */
export interface CutOff {
  side: SideName;
  /** The pair that holds the run. */
  from: number;
  /** Passages that are missing. */
  count: number;
}

/** A run of so many passages at the end, or of so large a share of the document, is no accident. */
const LONG_RUN = 6;
const SHORT_RUN = 3;
const SHARE_OF_RUN = 0.15;

/** Joins a long run of unpaired passages at the end into one, and says which side goes on. */
export function joinCutOff(pairs: Pair[], segments: Sides<Segment[]>): { pairs: Pair[]; cutOff?: CutOff } {
  const cutOff = cutOffOf(pairs, segments);
  if (!cutOff) return { pairs };
  const { side, from } = cutOff;
  const rest = pairs.slice(from).flatMap((pair) => pair[side]);
  return { pairs: [...pairs.slice(0, from), { original: [], other: [], [side]: rest, score: 0 }], cutOff };
}

function cutOffOf(pairs: Pair[], segments: Sides<Segment[]>): CutOff | undefined {
  const last = pairs.at(-1);
  const whole = last && [last.original, last.other].findIndex((ids) => ids.length === 0);
  if (!last || whole === undefined || whole < 0) return undefined;
  const side: SideName = whole === 1 ? 'original' : 'other';
  let [from, count] = [pairs.length, 0];
  while (from > 0 && pairs[from - 1]![opposite(side)].length === 0) {
    from -= 1;
    count += pairs[from]![side].length;
  }
  const enough = count >= LONG_RUN || (count >= SHORT_RUN && count >= SHARE_OF_RUN * segments[side].length);
  // With nothing paired at all, the two are not versions of one document.
  return enough && from > 0 ? { side, from, count } : undefined;
}

/** How far from a missing passage a changed amount may have gone. */
const REACH = 3;

/**
 * Joins a passage that seems to be missing to the pair beside it when that
 * pair has gained an amount much like the one that went. A reworded sentence
 * with £1,090 for £1,009 is then compared with its original.
 */
export function joinByAmount(pairs: Pair[], items: Items[]): Pair[] {
  const result = pairs.map((pair) => ({ ...pair, original: [...pair.original], other: [...pair.other] }));
  const joined = new Set<number>();
  const openAmounts = (index: number, side: SideName): Mention[] =>
    items[index]![side].filter(({ atom, state, mention }) => atom.firm && state === 'open' && mention.value.replace(/\D/g, '').length >= 3).map(({ mention }) => mention);
  pairs.forEach((pair, index) => {
    if (pair.original.length > 0 && pair.other.length > 0) return;
    const side: SideName = pair.other.length === 0 ? 'original' : 'other';
    const lost = openAmounts(index, side);
    const near = Array.from({ length: 2 * REACH + 1 }, (_, at) => index + at - REACH).filter((at) => at !== index && !joined.has(at) && pairs[at] && pairs[at]![opposite(side)].length > 0);
    const host = near.find((at) => openAmounts(at, opposite(side)).some((found) => lost.some((gone) => areAlike(gone, found))));
    if (host === undefined) return;
    result[host]![side].push(...pair[side]);
    result[host]![side].sort((a, b) => a - b);
    joined.add(index);
  });
  return joined.size === 0 ? pairs : result.filter((_, index) => !joined.has(index));
}

const areAlike = (a: Mention, b: Mention): boolean =>
  a.kind === b.kind && a.value.length === b.value.length && a.value !== b.value && editDistance(a.value, b.value) <= 2;

export function passageFindings(
  pairs: Pair[],
  segments: Sides<Segment[]>,
  readings: Sides<Reading[]>,
  items: Items[],
  basis: PassageBasis,
  cutOff: CutOff | undefined,
): Draft[] {
  const unpairedOn = (side: SideName): Set<number> =>
    new Set(pairs.filter((pair) => pair[opposite(side)].length === 0).flatMap((pair) => pair[side]));
  const unpaired = { original: unpairedOn('original'), other: unpairedOn('other') };
  const openBlocks = { original: new Set<number>(), other: new Set<number>() };
  for (const side of ['original', 'other'] as const) {
    for (const item of segments[side]) if (!unpaired[side].has(item.id)) openBlocks[side].add(item.block);
  }
  const isWholeBlock = (side: SideName, id: number): boolean => !openBlocks[side].has(segments[side][id]!.block);
  const draftOf = (side: SideName, index: number, ids: number[], strong: boolean): Draft => {
    const spans = ids.map((id) => span(id, { start: 0, end: segments[side][id]!.text.length }));
    const draft = oneSided('passage', side, index, spans, ids.map((id) => segments[side][id]!.text).join(' '));
    return { ...draft, strength: strong ? 'strong' : 'weak', basis: basis === 'back-translation' ? basis : 'rules' };
  };
  return pairs.flatMap((pair, index): Draft[] => {
    const side: SideName | undefined =
      pair.other.length === 0 ? 'original' : pair.original.length === 0 ? 'other' : undefined;
    if (!side) return [];
    const ids = pair[side];
    if (index === cutOff?.from) return [draftOf(side, index, ids, true)];
    if (basis === 'layout') {
      // Without any shared words, only the absence of a whole paragraph shows,
      // and an unpaired passage on the other side may well be its partner.
      const reach = segments[side][ids[0]!]!.text.length <= LABEL ? pairs.length : SURROUNDINGS;
      const around = pairs.slice(Math.max(0, index - reach), index + reach + 1);
      if (!isWholeBlock(side, ids[0]!) || around.some((near) => near[side].length === 0)) return [];
    }
    // A translation should leave nothing out, while a rewrite may drop a
    // greeting but not a deadline. An added passage is often only half of a
    // long sentence, so it too has to bring a fact.
    const untranslated = basis === 'back-translation' && side === 'original';
    const bare = ids.every((id) => isBareLabel(segments[side][id]!, readings[side][id]!));
    // Where the other side has an unpaired passage in the same place, this one
    // may only have been put in words that share nothing with it.
    const isLost = (): boolean => !hasRival(index, opposite(side), pairs) && (untranslated || losesWord(index, side, pairs, readings));
    const strong = !bare && basis !== 'layout' && (losesFigure(index, side, pairs, items, readings) || isLost());
    return [draftOf(side, index, ids, strong)];
  });
}

// The two documents as a whole ---------------------------------------------------

/** Passages needed on each side before it can be said that two texts do not belong together. */
const ENOUGH_TO_JUDGE = 4;

/** Marks that any translation keeps: figures, dates, times, links and references. */
function marksOf(readings: Reading[]): Set<string> {
  return new Set(
    readings.flatMap(({ mentions }) =>
      mentions
        .filter(({ firm, label }) => firm && !label)
        .flatMap(({ atoms, value }) =>
          atoms.length === 0 ? [value] : atoms.map(({ type, values, code }) => (type === 'clock' ? `${(values[0] ?? 0) % 720}m` : (code ?? String(values[0]))))),
    ),
  );
}

function areUnrelated(pairs: Pair[], segments: Sides<Segment[]>, readings: Sides<Reading[]>, basis: PassageBasis): boolean {
  if (segments.original.length < ENOUGH_TO_JUDGE || segments.other.length < ENOUGH_TO_JUDGE) return false;
  if (basis !== 'layout') {
    const paired = pairs.filter(({ original, other, score }) => original.length > 0 && other.length > 0 && score >= 0.2).length;
    return paired < 0.2 * Math.min(segments.original.length, segments.other.length);
  }
  const [original, other] = [marksOf(readings.original), marksOf(readings.other)];
  const fewer = Math.min(original.size, other.size);
  const shared = [...original].filter((mark) => other.has(mark)).length;
  // A few marks on each side may differ by chance or by error, but not all of many.
  return fewer >= 3 && shared < 0.2 * fewer;
}

export function warningsFor(
  pairs: Pair[],
  segments: Sides<Segment[]>,
  readings: Sides<Reading[]>,
  basis: PassageBasis,
  cutOff: CutOff | undefined,
): Warning[] {
  const { original, other } = segments;
  if (original.length > 0 && original.length === other.length && original.every(({ text }, at) => text === other[at]!.text)) return [{ kind: 'identical' }];
  if (areUnrelated(pairs, segments, readings, basis)) return [{ kind: 'unrelated' }];
  return cutOff ? [{ kind: 'cut-off', side: opposite(cutOff.side), lastPair: cutOff.from - 1, missing: cutOff.count }] : [];
}
