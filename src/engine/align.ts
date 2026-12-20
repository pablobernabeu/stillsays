/**
 * Pairs the sentences of two versions of a document.
 *
 * Dynamic programming looks for the best ordered path through both lists.
 * When both sides can be read in English, shared words weighted by their
 * rarity decide. Without that, length, position, layout, figures, links and
 * names that survive translation have to do.
 */
import type { Pair, Segment } from './types.ts';
import type { Reading } from './facts.ts';
import { opposite } from './matching.ts';
import type { SideName } from './matching.ts';
import { fold } from './text.ts';

export interface AlignmentInput {
  original: Segment[];
  other: Segment[];
  originalReadings: Reading[];
  otherReadings: Reading[];
  /** English text of both sides, where there is one for each segment. */
  english?: { original: string[]; other: string[] };
}

/** Similarity from 0 to 1 of up to two sentences on each side. */
type Similarity = (i: number, sizeI: number, j: number, sizeJ: number) => number;

interface Settings {
  /** Similarity below which two sentences are better left apart. */
  threshold: number;
  /** Cost of joining sentences, for each extra sentence. */
  join: number;
  /** A joined sentence must fit better than either part by this much. */
  joinGain: number;
  /** Cost when only one of the two sentences opens a paragraph. */
  paragraph: number;
  /** Cost when a heading is paired with running text, and the like. */
  kind: number;
  /** Cost of joining sentences from two paragraphs. */
  acrossParagraphs: number;
  /**
   * How much better two sentences may fit crosswise and still be joined. With
   * nothing but figures to go by, a sentence that moved looks the same as two
   * dates that were exchanged, and that error has to show.
   */
  crossing: number;
}

const WITH_ENGLISH: Settings = { threshold: 0.12, join: 0.06, joinGain: 0.03, paragraph: 0.04, kind: 0.08, acrossParagraphs: 0.15, crossing: 2 };
const WITHOUT_ENGLISH: Settings = { threshold: 0.3, join: 0.2, joinGain: 0.02, paragraph: 0.15, kind: 0.15, acrossParagraphs: 0.3, crossing: 0.2 };

/** Longest document for which every combination of sentences is considered. */
const FULL_SEARCH = 600;

/**
 * The cells of a table of sentences against sentences that are looked at: all
 * of them in a letter, and only those near the diagonal in a long document,
 * where the whole table would take gigabytes.
 */
class Band {
  readonly width: number;
  readonly size: number;
  readonly #columns: number;
  /** The first column of each row. */
  readonly #starts: Int32Array;

  constructor(rows: number, columns: number) {
    const wide = Math.max(rows, columns) > FULL_SEARCH;
    const margin = wide ? Math.ceil(60 + Math.abs(rows - columns) + 0.06 * columns) : columns;
    // One more on each side for the sentences that join their neighbours.
    this.width = Math.min(columns + 2, 2 * margin + 4);
    this.size = (rows + 2) * this.width;
    this.#columns = columns;
    const whole = this.width === columns + 2;
    this.#starts = Int32Array.from({ length: rows + 2 }, (_, row) => (whole ? 0 : Math.max(0, Math.floor((row / rows) * columns) - margin)));
  }

  from(row: number): number {
    return this.#starts[row] ?? 0;
  }

  /** The place of a cell in a flat list, or -1 outside the band. */
  at(row: number, column: number): number {
    const within = column - (this.#starts[row] ?? 0);
    return within < 0 || within >= this.width || column > this.#columns ? -1 : row * this.width + within;
  }
}

type Weights = Map<string, number>;

class Shared {
  readonly #cells: Float32Array;
  readonly #band: Band;

  constructor(band: Band) {
    this.#cells = new Float32Array(band.size);
    this.#band = band;
  }

  add(i: number, j: number, value: number): void {
    const at = this.#band.at(i, j);
    if (at >= 0) this.#cells[at] = (this.#cells[at] ?? 0) + value;
  }

  /** Sum over a block of up to two rows and two columns. */
  sum(i: number, sizeI: number, j: number, sizeJ: number): number {
    let total = 0;
    for (let a = i; a < i + sizeI; a += 1) for (let b = j; b < j + sizeJ; b += 1) total += this.#cells[this.#band.at(a, b)] ?? 0;
    return total;
  }
}

/** Adds the products of shared terms, visiting only the pairs that share one. */
function products(left: Weights[], right: Weights[], shared: Shared, combine: (a: number, b: number) => number): void {
  const index = new Map<string, [number, number][]>();
  right.forEach((weights, j) => {
    for (const [term, weight] of weights) {
      const list = index.get(term);
      if (list) list.push([j, weight]);
      else index.set(term, [[j, weight]]);
    }
  });
  left.forEach((weights, i) => {
    for (const [term, weight] of weights) for (const [j, other] of index.get(term) ?? []) shared.add(i, j, combine(weight, other));
  });
}

// With English on both sides ------------------------------------------------

function terms(text: string): Weights {
  const counts: Weights = new Map();
  for (const word of fold(text).match(/[\p{L}\p{N}]+/gu) ?? []) {
    counts.set(word, (counts.get(word) ?? 0) + 1);
    // Word beginnings let 'apply' meet 'application'.
    if (word.length > 4) {
      const root = `${word.slice(0, 5)}*`;
      counts.set(root, (counts.get(root) ?? 0) + 0.7);
    }
  }
  return counts;
}

function weigh(all: Weights[]): void {
  const documents = new Map<string, number>();
  for (const counts of all) for (const term of counts.keys()) documents.set(term, (documents.get(term) ?? 0) + 1);
  for (const counts of all) {
    for (const [term, count] of counts) {
      const rarity = Math.log((all.length + 2) / ((documents.get(term) ?? 1) + 0.5));
      counts.set(term, Math.sqrt(count) * Math.max(0.05, rarity));
    }
  }
}

const squared = (weights: Weights): number => {
  let total = 0;
  for (const weight of weights.values()) total += weight * weight;
  return total;
};

/** Twice the product of two neighbours, for the length of their sum. */
function neighbours(list: Weights[]): number[] {
  return list.map((weights, i) => {
    let total = 0;
    for (const [term, weight] of weights) total += weight * (list[i + 1]?.get(term) ?? 0);
    return 2 * total;
  });
}

interface Overlap {
  similarity: Similarity;
  /** Share of one sentence, by the weight of its words, that some sentences of the other side hold. */
  held: (side: SideName, id: number, among: number[]) => number;
}

function measureOverlap(original: string[], other: string[], band: Band): Overlap {
  const left = original.map(terms);
  const right = other.map(terms);
  weigh([...left, ...right]);
  const common = new Shared(band);
  products(left, right, common, (a, b) => a * b);
  const [leftSquares, rightSquares] = [left.map(squared), right.map(squared)];
  const [leftNext, rightNext] = [neighbours(left), neighbours(right)];
  const norm = (squares: number[], next: number[], at: number, size: number): number =>
    (squares[at] ?? 0) + (size === 2 ? (squares[at + 1] ?? 0) + (next[at] ?? 0) : 0);
  const similarity: Similarity = (i, sizeI, j, sizeJ) => {
    if (sizeI === 1 && sizeJ === 1 && original[i] === other[j]) return 1;
    const length = Math.sqrt(norm(leftSquares, leftNext, i, sizeI) * norm(rightSquares, rightNext, j, sizeJ));
    return length === 0 ? 0 : Math.min(0.999, common.sum(i, sizeI, j, sizeJ) / length);
  };
  const held: Overlap['held'] = (side, id, among) => {
    const [mine, theirs] = side === 'original' ? [left, right] : [right, left];
    let [shared, all] = [0, 0];
    for (const [term, weight] of mine[id] ?? []) {
      all += weight;
      if (among.some((at) => theirs[at]?.has(term))) shared += weight;
    }
    return all === 0 ? 1 : shared / all;
  };
  return { similarity, held };
}

// Without English -----------------------------------------------------------

/** Marks that tend to survive translation, with a weight for each. */
function anchors(segment: Segment, reading: Reading): Weights {
  const marks: Weights = new Map();
  for (const mention of reading.mentions) {
    if (mention.atoms.length === 0) marks.set(`@${mention.value}`, 2);
    for (const part of mention.atoms) {
      // The number of a clause is no fact, and yet a good sign of its place.
      if (!part.firm && !mention.label) continue;
      const [value] = part.values;
      if (value === undefined) continue;
      if (part.type === 'month') marks.set(`month ${value}`, 1);
      // Midday and midnight conventions differ, so the hour counts modulo 12.
      else if (part.type === 'clock') marks.set(`time ${value % 720}`, 1.5);
      else marks.set(`figure ${value}`, value < 10 ? 0.5 : value < 100 ? 1 : 1.5);
    }
  }
  for (const word of segment.text.match(/[A-Za-zÀ-ɏ][\wÀ-ɏ'’-]{2,}/gu) ?? []) {
    const plain = fold(word);
    const name = /^\p{Lu}/u.test(word) ? 1 : 0.4;
    marks.set(plain, Math.max(marks.get(plain) ?? 0, plain.length > 3 ? name : 0.2));
    if (plain.length > 5) marks.set(`${plain.slice(0, 5)}*`, 0.4);
  }
  return marks;
}

function layoutSimilarity(input: AlignmentInput, band: Band): Similarity {
  const { original, other } = input;
  const left = original.map((segment, i) => anchors(segment, input.originalReadings[i]!));
  const right = other.map((segment, j) => anchors(segment, input.otherReadings[j]!));
  // An anchor that appears all over the document says little about any place.
  const uses = new Map<string, number>();
  for (const marks of [...left, ...right]) for (const mark of marks.keys()) uses.set(mark, (uses.get(mark) ?? 0) + 1);
  for (const side of [left, right]) {
    const opposite = side === left ? right : left;
    const known = new Set(opposite.flatMap((marks) => [...marks.keys()]));
    for (const marks of side) {
      for (const [mark, weight] of marks) {
        // Words that the other document never uses are translated words.
        if (!known.has(mark) && !/^(?:@|figure |month |time )/.test(mark)) marks.delete(mark);
        else marks.set(mark, weight / Math.sqrt(Math.max(1, (uses.get(mark) ?? 2) / 2)));
      }
    }
  }
  const common = new Shared(band);
  products(left, right, common, Math.min);
  const total = (list: Weights[]): number[] => list.map((marks) => [...marks.values()].reduce((sum, weight) => sum + weight, 0));
  const [leftTotal, rightTotal] = [total(left), total(right)];
  const lengths = (segments: Segment[]): number[] => segments.map((segment) => segment.text.length + 3);
  const [leftLength, rightLength] = [lengths(original), lengths(other)];
  const add = (list: number[], at: number, size: number): number => (list[at] ?? 0) + (size === 2 ? (list[at + 1] ?? 0) : 0);
  const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);
  const ratio = (sum(rightLength) + 200) / (sum(leftLength) + 200);

  return (i, sizeI, j, sizeJ) => {
    const a = add(leftLength, i, sizeI);
    const b = add(rightLength, j, sizeJ);
    // Short sentences vary more in relative length than long ones.
    const spread = 0.22 + 1.1 / Math.sqrt(Math.min(a, b / ratio));
    const distance = Math.log(b / (a * ratio)) / spread;
    const length = Math.exp(-0.5 * distance * distance);
    const shared = common.sum(i, sizeI, j, sizeJ);
    const all = add(leftTotal, i, sizeI) + add(rightTotal, j, sizeJ);
    const evidence = 1 - Math.exp(-all / 2.5);
    const agreement = all === 0 ? 0 : Math.min(1, (2 * shared) / all);
    const place = 1 - Math.abs((i + sizeI / 2) / original.length - (j + sizeJ / 2) / other.length);
    return 0.45 * length + 0.45 * (evidence * agreement + (1 - evidence) * 0.5) + 0.1 * place;
  };
}

// Search --------------------------------------------------------------------

interface Move {
  sizeI: number;
  sizeJ: number;
}

const MOVES: Move[] = [
  { sizeI: 1, sizeJ: 1 }, { sizeI: 1, sizeJ: 0 }, { sizeI: 0, sizeJ: 1 },
  { sizeI: 2, sizeJ: 1 }, { sizeI: 1, sizeJ: 2 }, { sizeI: 2, sizeJ: 2 },
];

const opens = (segments: Segment[], at: number): boolean => at === 0 || segments[at]?.block !== segments[at - 1]?.block;

const group = (segment: Segment | undefined): string =>
  segment?.kind === 'heading' ? 'heading' : segment?.kind === 'table-cell' ? 'cell' : 'text';

/** Every join is weighed against its parts, so the single pairs are worth keeping. */
function remember(similarity: Similarity, band: Band): Similarity {
  const known = new Float32Array(band.size).fill(-1);
  return (i, sizeI, j, sizeJ) => {
    const at = band.at(i, j);
    if (sizeI !== 1 || sizeJ !== 1 || at < 0) return similarity(i, sizeI, j, sizeJ);
    const value = known[at] ?? -1;
    return value >= 0 ? value : (known[at] = similarity(i, 1, j, 1));
  };
}

function search(original: Segment[], other: Segment[], measure: Similarity, settings: Settings, band: Band): Pair[] {
  const similarity = remember(measure, band);
  const best = new Float64Array(band.size).fill(Number.NEGATIVE_INFINITY);
  const choice = new Int8Array(band.size).fill(-1);
  best[0] = 0;

  const [opening, openingOther] = [original.map((_, i) => opens(original, i)), other.map((_, j) => opens(other, j))];
  const [groups, otherGroups] = [original.map(group), other.map(group)];
  /** The fit that sentences must reach together before joining them says more than pairing them. */
  const enoughToJoin = (i: number, sizeI: number, j: number, sizeJ: number): number => {
    const first = similarity(i, 1, j, 1);
    const last = similarity(i + sizeI - 1, 1, j + sizeJ - 1, 1);
    if (sizeI !== sizeJ) return Math.max(first, last) + settings.joinGain;
    // Two by two is for sentences whose contents were shared out anew. When
    // each sentence has its own partner, the pairs are more useful.
    const crossed = similarity(i, 1, j + 1, 1) + similarity(i + 1, 1, j, 1);
    if (crossed - first - last > settings.crossing) return Number.POSITIVE_INFINITY;
    return Math.max(first + last, crossed) / 2 + 3 * settings.joinGain;
  };
  const gain = (i: number, j: number, { sizeI, sizeJ }: Move): number => {
    if (sizeI === 0 || sizeJ === 0) return 0;
    const fit = similarity(i, sizeI, j, sizeJ);
    let cost = 0;
    if (opening[i] !== openingOther[j]) cost += settings.paragraph;
    if (groups[i] !== otherGroups[j]) cost += settings.kind;
    if (sizeI + sizeJ > 2) {
      const mixed = (sizeI === 2 && groups[i] !== groups[i + 1]) || (sizeJ === 2 && otherGroups[j] !== otherGroups[j + 1]);
      if (mixed || fit < enoughToJoin(i, sizeI, j, sizeJ)) return Number.NEGATIVE_INFINITY;
      cost += settings.join * (sizeI + sizeJ - 2);
      if (sizeI === 2 && opening[i + 1]) cost += settings.acrossParagraphs;
      if (sizeJ === 2 && openingOther[j + 1]) cost += settings.acrossParagraphs;
    }
    return ((sizeI + sizeJ) / 2) * (fit - settings.threshold) - cost;
  };

  for (let i = 0; i <= original.length; i += 1) {
    const from = band.from(i);
    const to = Math.min(other.length, from + band.width - 1);
    for (let j = from; j <= to; j += 1) {
      const here = band.at(i, j);
      MOVES.forEach((move, index) => {
        const [a, b] = [i - move.sizeI, j - move.sizeJ];
        if (a < 0 || b < 0) return;
        const start = best[band.at(a, b)] ?? Number.NEGATIVE_INFINITY;
        if (start === Number.NEGATIVE_INFINITY) return;
        const value = start + gain(a, b, move);
        if (value > best[here]!) {
          best[here] = value;
          choice[here] = index;
        }
      });
    }
  }

  const pairs: Pair[] = [];
  let [i, j] = [original.length, other.length];
  while (i > 0 || j > 0) {
    const move = MOVES[choice[band.at(i, j)] ?? -1];
    if (!move) throw new Error('The alignment path is broken');
    i -= move.sizeI;
    j -= move.sizeJ;
    pairs.push({
      original: Array.from({ length: move.sizeI }, (_, k) => i + k),
      other: Array.from({ length: move.sizeJ }, (_, k) => j + k),
      score: move.sizeI === 0 || move.sizeJ === 0 ? 0 : similarity(i, move.sizeI, j, move.sizeJ),
    });
  }
  return pairs.reverse();
}

// Leftovers -------------------------------------------------------------------

/** How alike two leftovers must be before they are paired. */
interface Leniency {
  /** When they stand in the same gap, where little else can be meant. */
  sameGap: number;
  /** When one of them moved to another place nearby. */
  moved: number;
}

const LENIENT_WITH_ENGLISH: Leniency = { sameGap: 0.05, moved: 0.2 };
/**
 * Without shared words a lost passage cannot be told from a replaced or moved
 * one, as in a list of countries that each language sorts in its own way.
 */
const LENIENT_WITHOUT_ENGLISH: Leniency = { sameGap: 0, moved: 0.3 };
/** Up to this length, two passages of one kind in the same gap are paired whatever their words: 'Kind regards' and 'Yours sincerely'. */
const SHORT = 40;
/** Farthest that a moved passage is looked for, in pairs. */
const NEARBY = 12;
/** Share of a leftover sentence that a neighbouring pair must hold to take it in. */
const HELD = 0.3;
/** A joined sentence of which less is held belongs elsewhere. */
const STRANGE = 0.2;
/** Most sentences that one side of a pair can grow to. */
const LARGEST = 4;

const isComplete = (pair: Pair): boolean => pair.original.length > 0 && pair.other.length > 0;

/**
 * Pairs leftovers of both sides. An ordered path cannot follow a sentence that
 * moved within its paragraph, and it passes over a sentence that was reworded
 * beyond recognition.
 */
function pairLeftovers(pairs: Pair[], { original, other }: AlignmentInput, similarity: Similarity, leniency: Leniency, band: Band): Pair[] {
  const blockPairs = new Set<string>();
  const gaps = new Map<Pair, number>();
  let gap = 0;
  for (const pair of pairs) {
    if (isComplete(pair)) gap += 1;
    gaps.set(pair, gap);
    for (const i of pair.original) for (const j of pair.other) blockPairs.add(`${original[i]?.block} ${other[j]?.block}`);
  }
  const position = new Map(pairs.map((pair, index) => [pair, index]));
  const apart = (from: Pair, to: Pair): number => Math.abs((position.get(from) ?? 0) - (position.get(to) ?? 0));
  const isNear = (from: Pair, to: Pair): boolean => {
    const [a, b] = [original[from.original[0]!]!, other[to.other[0]!]!];
    return blockPairs.has(`${a.block} ${b.block}`) || (apart(from, to) <= NEARBY && group(a) === group(b));
  };
  // A heading or a short label is often worded anew, and nothing else can stand in its place.
  const isInterchangeable = (a: Segment, b: Segment): boolean =>
    group(a) === group(b) && (group(a) === 'heading' || (a.text.length <= SHORT && b.text.length <= SHORT));
  const candidates: { from: Pair; to: Pair; score: number }[] = [];
  const added = pairs.filter((pair) => pair.original.length === 0);
  for (const from of pairs.filter((pair) => pair.other.length === 0)) {
    for (const to of added) {
      const [i, j] = [from.original[0]!, to.other[0]!];
      const together = gaps.get(from) === gaps.get(to);
      if (band.at(i, j) < 0 || (!together && !isNear(from, to))) continue;
      const score = similarity(i, 1, j, 1);
      const needed = !together ? leniency.moved : isInterchangeable(original[i]!, other[j]!) ? 0 : leniency.sameGap;
      if (score >= needed) candidates.push({ from, to, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const used = new Set<Pair>();
  const replaced = new Map<Pair, Pair>();
  for (const { from, to, score } of candidates) {
    if (used.has(from) || used.has(to)) continue;
    used.add(from).add(to);
    replaced.set(from, { original: from.original, other: to.other, score });
  }
  return pairs.filter((pair) => !used.has(pair) || replaced.has(pair)).map((pair) => replaced.get(pair) ?? pair);
}

/** Takes a sentence out of a joined pair when the other side shows no trace of it. */
function expelStrangers(pairs: Pair[], held: Overlap['held'], similarity: Similarity): Pair[] {
  return pairs.flatMap((pair) => {
    if (!isComplete(pair) || pair.original.length + pair.other.length === 2) return [pair];
    const stays = (side: SideName): number[] => pair[side].filter((id) => held(side, id, pair[opposite(side)]) >= STRANGE);
    const [original, other] = [stays('original'), stays('other')];
    if (original.length === 0 || other.length === 0) return [pair];
    const strangers = [
      ...pair.original.filter((id) => !original.includes(id)).map((id): Pair => ({ original: [id], other: [], score: 0 })),
      ...pair.other.filter((id) => !other.includes(id)).map((id): Pair => ({ original: [], other: [id], score: 0 })),
    ];
    if (strangers.length === 0) return [pair];
    const rest: Pair = { original, other, score: similarity(original[0]!, original.length, other[0]!, other.length) };
    const isBefore = (one: Pair): boolean => (one.original[0] ?? Infinity) < original[0]! || (one.other[0] ?? Infinity) < other[0]!;
    return [...strangers.filter(isBefore), rest, ...strangers.filter((one) => !isBefore(one))];
  });
}

/** Gives a leftover to the pair beside it whose other side already says the same. */
function absorbLeftovers(pairs: Pair[], held: Overlap['held']): Pair[] {
  const result = pairs.map((pair) => ({ ...pair, original: [...pair.original], other: [...pair.other] }));
  const absorbed = new Set<Pair>();
  result.forEach((pair, index) => {
    if (isComplete(pair)) return;
    const side: SideName = pair.other.length === 0 ? 'original' : 'other';
    const id = pair[side][0]!;
    const beside = [-1, 1].flatMap((step) => {
      let at = index + step;
      while (result[at] && !isComplete(result[at]!)) at += step;
      const host = result[at];
      return host && host[side].length < LARGEST ? [{ host, share: held(side, id, host[opposite(side)]) }] : [];
    });
    beside.sort((a, b) => b.share - a.share);
    const [best] = beside;
    if (!best || best.share < HELD) return;
    best.host[side].push(id);
    best.host[side].sort((a, b) => a - b);
    absorbed.add(pair);
  });
  return result.filter((pair) => !absorbed.has(pair));
}

/** Neighbouring leftovers from one paragraph are one missing passage. */
function joinLeftovers(pairs: Pair[], original: Segment[], other: Segment[]): Pair[] {
  const result: Pair[] = [];
  const follows = (segments: Segment[], a: number[], b: number[]): boolean => {
    const [last, next] = [a[a.length - 1], b[0]];
    return last !== undefined && next === last + 1 && segments[last]?.block === segments[next]?.block;
  };
  for (const pair of pairs) {
    const previous = result[result.length - 1];
    if (previous && pair.other.length === 0 && previous.other.length === 0 && follows(original, previous.original, pair.original)) {
      previous.original.push(...pair.original);
    } else if (previous && pair.original.length === 0 && previous.original.length === 0 && follows(other, previous.other, pair.other)) {
      previous.other.push(...pair.other);
    } else {
      result.push(pair);
    }
  }
  return result;
}

export function align(input: AlignmentInput): Pair[] {
  const { original, other, english } = input;
  if (original.length === 0 || other.length === 0) {
    return [
      ...original.map((_, i): Pair => ({ original: [i], other: [], score: 0 })),
      ...other.map((_, j): Pair => ({ original: [], other: [j], score: 0 })),
    ];
  }
  const band = new Band(original.length, other.length);
  if (!english) {
    const similarity = layoutSimilarity(input, band);
    const ordered = search(original, other, similarity, WITHOUT_ENGLISH, band);
    return joinLeftovers(pairLeftovers(ordered, input, similarity, LENIENT_WITHOUT_ENGLISH, band), original, other);
  }
  const { similarity, held } = measureOverlap(english.original, english.other, band);
  const ordered = search(original, other, similarity, WITH_ENGLISH, band);
  const loosened = expelStrangers(ordered, held, similarity);
  const pairs = absorbLeftovers(pairLeftovers(loosened, input, similarity, LENIENT_WITH_ENGLISH, band), held);
  return joinLeftovers(pairs, original, other);
}
