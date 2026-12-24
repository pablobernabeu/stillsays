/** Turns figures, dates, times, weekdays and links that do not agree into findings. */
import type { CheckId, FindingNote, Pair, Segment, Strength } from './types.ts';
import { conversionBetween } from './conversion.ts';
import type { Measured } from './conversion.ts';
import { CHECK_OF, oneSided, span } from './drafts.ts';
import type { Draft } from './drafts.ts';
import type { Mention, Reading } from './facts.ts';
import { sameValue } from './figures.ts';
import { editDistance, isTrivial, neighboursOf, opposite, surplusOf } from './matching.ts';
import type { Item, Items, SideName } from './matching.ts';
import { compareCodes } from './read-addresses.ts';
import { addDuration, isDose, isTemperature, isTime, sameDuration, sameKind, unitsFit } from './units.ts';
import type { Unit } from './units.ts';

/** What the rules for one pair of passages need to know about the rest. */
export interface FactContext {
  pairs: Pair[];
  items: Items[];
  readings: Record<SideName, Reading[]>;
  segments: Record<SideName, Segment[]>;
  /** The side in English, whose units may have been converted. */
  english: SideName | undefined;
  rewrite: boolean;
  /** The check that dates belong to. Without a list of months they count as figures. */
  dates: CheckId;
}

interface Remark {
  note?: FindingNote;
  strength?: Strength;
  /** Shows the unit beside the figure. */
  measured?: boolean;
}

const measuredIn = (segments: Record<SideName, Segment[]>, side: SideName, { segment, mention, atom }: Item): Measured => ({
  text: segments[side][segment]!.text, start: mention.start, end: mention.end, values: atom.values,
});

/** True when one figure is the other after a conversion such as miles to kilometres. */
const isConverted = (a: Item, b: Item, { segments, english }: FactContext): boolean =>
  english !== undefined && conversionBetween(measuredIn(segments, 'original', a), measuredIn(segments, 'other', b), english);

// Units, currencies and signs ------------------------------------------------

/** Two figures that are equal and still do not mean the same. */
interface Clash extends Remark {
  a: Item;
  b: Item;
}

const mainValue = ({ atom }: Item): number | undefined => (atom.type === 'figure' && atom.code === undefined ? atom.values[0] : undefined);

function equalFigures(a: Item, b: Item): boolean {
  const [x, y] = [mainValue(a), mainValue(b)];
  return x !== undefined && y !== undefined && sameValue(x, y);
}

function isWrittenLikewise({ atom: a }: Item, { atom: b }: Item): boolean {
  return a.minus === b.minus && (a.units.length === 0 || b.units.length === 0 || a.units.some((unit) => b.units.includes(unit)));
}

/**
 * Finds figures that agree while their units, currencies or signs do not. Both
 * have to lack any better partner, so that '5 mg in 5 ml' is not compared
 * crosswise.
 */
function clashesIn(index: number, context: FactContext): Clash[] {
  const { items, pairs, readings, rewrite } = context;
  const fits = (a: Item, b: Item): boolean => isWrittenLikewise(a, b) || (a.atom.minus === b.atom.minus && unitsFit(a.atom.units, b.atom.units, rewrite));
  const isLonely = (item: Item, side: SideName): boolean =>
    items[index]![opposite(side)].every((other) => !equalFigures(item, other) || !fits(item, other)) &&
    neighboursOf(index, pairs).every((near) =>
      items[near]![opposite(side)].every((other) => other.atom.units.length === 0 || !equalFigures(item, other) || !fits(item, other)),
    );
  const isBelowZero = (item: Item, side: SideName): boolean => item.atom.minus || readings[side][item.segment]!.belowZero;
  const clashes: Clash[] = [];
  const used = new Set<Item>();
  for (const a of items[index]!.original) {
    if (mainValue(a) === undefined || a.atom.units.length === 0 && !a.atom.minus) continue;
    const b = items[index]!.other.find((other) => !used.has(other) && equalFigures(a, other) && !fits(a, other));
    if (!b || !isLonely(a, 'original') || !isLonely(b, 'other')) continue;
    const { atom: x } = a;
    const { atom: y } = b;
    const unitDiffers = !unitsFit(x.units, y.units, rewrite);
    // 'A pint a day' and 'un litro al día' hold two articles that have nothing to do with each other.
    const inDigits = x.digits && y.digits;
    if (unitDiffers && !inDigits && !sameKind(x.units, y.units)) continue;
    // '30 yards' is close to '30 metres', so nobody would put it otherwise.
    if (unitDiffers && isConverted(a, b, context)) {
      used.add(b);
      clashes.push({ a, b, note: 'likely-conversion', measured: true });
      continue;
    }
    let strength: Strength = x.firm || y.firm || rewrite || inDigits ? 'strong' : 'weak';
    if (!unitDiffers) {
      // 'Below zero' may say it elsewhere in the sentence.
      if (isBelowZero(a, 'original') === isBelowZero(b, 'other')) continue;
      if (!isTemperature([...x.units, ...y.units])) strength = 'weak';
    }
    used.add(b);
    clashes.push({ a, b, note: 'unit-differs', strength, measured: true });
  }
  return clashes;
}

/** '1,125 mg' is one thousand in English and little more than one in Spanish. */
function misreadMarks({ original, other }: Items): Clash[] {
  const isSecond = (item: Item, value: number): boolean =>
    item.atom.unscaled.length === 0 && item.atom.values.length === 2 && sameValue(item.atom.values[1] ?? 0, value) && /^\d{1,3}[.,]\d{3}\b/.test(item.mention.plain);
  return original.flatMap((a): Clash[] => {
    const value = mainValue(a);
    if (value === undefined || !isDose(a.atom.units)) return [];
    const others = other.filter((b) => isDose(b.atom.units) && mainValue(b) !== undefined);
    if (others.some((b) => equalFigures(a, b))) return [];
    const b = others.find((item) => isSecond(item, value) || isSecond(a, mainValue(item)!));
    return b ? [{ a, b, strength: 'weak', measured: true }] : [];
  });
}

/** Share of the digits of a telephone number that have to stay for it to be the same one, miswritten. */
const SAME_DIGITS = 0.5;

/**
 * '0800 731 0297' that became '8000 731 0297' no longer looks like a telephone
 * number, so its groups are gathered here.
 */
function brokenPhones(items: Items): { phone: Item; loose: Item[]; side: SideName }[] {
  return (['original', 'other'] as const).flatMap((side) =>
    items[side].flatMap((phone) => {
      if (phone.mention.kind !== 'phone' || phone.state === 'matched') return [];
      const groups: string[] = phone.mention.plain.match(/\d+/g) ?? [];
      const figures = items[opposite(side)].filter(({ mention, atom, state }) => mention.kind === 'number' && atom.digits && atom.code === undefined && state !== 'matched');
      const kept = (item: Item): boolean => groups.includes(item.mention.plain);
      const share = figures.filter(kept).reduce((sum, { mention }) => sum + mention.plain.length, 0) / groups.join('').length;
      const start = figures.findIndex((item) => kept(item) || (item.mention.plain.length >= 3 && groups.some((group) => group.length === item.mention.plain.length)));
      const loose = figures.slice(start, start + groups.length).filter((item, _, [first]) => item.segment === first!.segment);
      return share < SAME_DIGITS ? [] : [{ phone, loose, side }];
    }),
  );
}

// Lengths of time ---------------------------------------------------------------

/** One length of time, which may take two figures: '1 hour 30 minutes'. */
interface Length {
  items: Item[];
  value: number;
  unit: Unit;
}

/** Farthest that the minutes may stand from their hour: ' and ', ' y '. */
const LINK = 5;

function lengthsIn(items: Item[]): Length[] {
  const timed = items.filter((item) => item.atom.type === 'figure' && isTime(item.atom.units));
  const lengths = timed.map((item): Length => ({ items: [item], value: item.atom.values[0] ?? 0, unit: item.atom.units[0]! }));
  timed.forEach((item, index) => {
    const next = timed[index + 1];
    if (!next || next.segment !== item.segment) return;
    const gap = next.mention.from - (item.mention.unitEnd ?? item.mention.to);
    const unit = next.atom.units[0]!;
    const sum = addDuration(item.atom.values[0] ?? 0, item.atom.units[0]!, next.atom.values[0] ?? 0, unit);
    if (gap >= 0 && gap <= LINK && sum !== undefined) lengths.unshift({ items: [item, next], value: sum, unit });
  });
  return lengths;
}

// Figures, dates and times -----------------------------------------------------

/** How likely it is that one item took the place of the other, or -1 if it cannot have. */
function likeness(a: Item, b: Item, texts: Record<SideName, Segment[]>): number {
  if ((a.mention.kind === 'phone') !== (b.mention.kind === 'phone')) return -1;
  if ((a.atom.type === 'month') !== (b.atom.type === 'month')) return -1;
  const [left, right] = [a, b].map(({ atom }) => atom.code ?? String(atom.values[0])) as [string, string];
  const spelling = 1 - editDistance(left, right) / Math.max(left.length, right.length);
  const place = (item: Item, side: SideName): number =>
    item.mention.start / Math.max(1, texts[side][item.segment]?.text.length ?? 1);
  const near = 1 - Math.abs(place(a, 'original') - place(b, 'other'));
  const sameSort = (a.mention.kind === b.mention.kind ? 1 : 0) + (a.atom.type === b.atom.type ? 1 : 0) + ((a.atom.code === undefined) === (b.atom.code === undefined) ? 0.5 : 0);
  const sameUnit = a.atom.units.some((unit) => b.atom.units.includes(unit)) ? 1 : 0;
  const standing = (item: Item): number => (item.state === 'open' ? 1 : item.spare ? 0.5 : 0);
  return sameSort + sameUnit + spelling * 1.5 + near + standing(a) + standing(b);
}

const partOf = ({ atoms }: Mention, type: 'month' | 'figure'): number | undefined => atoms.find((atom) => atom.type === type)?.values[0];

/** '06/04' on one side and '4 June' on the other. */
function isDayForMonth(a: Mention, b: Mention): boolean {
  const [day, month] = [partOf(a, 'figure'), partOf(a, 'month')];
  return a.kind === 'date' && b.kind === 'date' && day !== undefined && day !== month && day === partOf(b, 'month') && month === partOf(b, 'figure');
}

/** Collects the findings of one pair so that no fact is reported twice. */
class FactFindings {
  readonly drafts: Draft[] = [];
  readonly #of = new Map<Mention, Draft>();
  readonly #pair: number;
  readonly #dates: CheckId;

  constructor(pair: number, dates: CheckId) {
    this.#pair = pair;
    this.#dates = dates;
  }

  #checkOf({ kind }: Mention): CheckId {
    return kind === 'date' ? this.#dates : CHECK_OF[kind];
  }

  has(item: Item): boolean {
    return this.#of.has(item.mention);
  }

  changed(a: Item, b: Item, { note, strength, measured }: Remark = {}): void {
    const known = this.#of.get(a.mention) ?? this.#of.get(b.mention);
    if (known) {
      // Two parts of one date changed, or one date was split in two.
      if (!this.#of.has(a.mention)) known.original.push(span(a.segment, a.mention));
      if (!this.#of.has(b.mention)) known.other.push(span(b.segment, b.mention));
      this.#of.set(a.mention, known).set(b.mention, known);
      return;
    }
    const [from, to] = [a.mention, b.mention].map((mention) => (measured && mention.measured) || mention) as [Mention, Mention];
    const exchanged = a.exchanged || isDayForMonth(a.mention, b.mention);
    const remark = exchanged ? 'places-exchanged' : note;
    const draft: Draft = {
      check: this.#checkOf(a.mention.kind === 'number' ? b.mention : a.mention), change: 'changed',
      strength: exchanged ? 'strong' : (strength ?? (note ? 'weak' : 'strong')), basis: 'rules', pair: this.#pair,
      original: [span(a.segment, from)], other: [span(b.segment, to)],
      originalValue: from.text, otherValue: to.text, ...(remark ? { note: remark } : {}),
    };
    this.#of.set(a.mention, draft).set(b.mention, draft);
    this.drafts.push(draft);
  }

  /** Adds an item to the finding that its partner already has, if there is one. */
  extend(item: Item, partner: Item, side: SideName): boolean {
    const known = this.#of.get(partner.mention);
    if (!known || known[side].length === 0) return false;
    const { start, end } = item.mention;
    const isShown = known[side].some((one) => one.segment === item.segment && one.start <= start && end <= one.end);
    if (!isShown) known[side].push(span(item.segment, item.mention));
    this.#of.set(item.mention, known);
    return true;
  }

  alone(item: Item, side: SideName, note?: FindingNote): void {
    if (this.#of.has(item.mention)) return;
    const { text } = item.mention;
    const check = this.#checkOf(item.mention);
    const where = span(item.segment, item.mention);
    // A figure that is repeated within one pair is still one fact.
    const twin = this.drafts.find(
      (draft) =>
        draft.check === check && draft[opposite(side)].length === 0 &&
        (side === 'original' ? draft.originalValue : draft.otherValue) === text,
    );
    if (twin) {
      twin[side].push(where);
      this.#of.set(item.mention, twin);
      return;
    }
    const draft = { ...oneSided(check, side, this.#pair, [where], text), ...(note ? { note } : {}) };
    this.#of.set(item.mention, draft);
    this.drafts.push(draft);
  }
}

/** 'EU27' became 'UE27', which is most likely the same union in another language. */
const isDoubtfulCode = ({ atom: a }: Item, { atom: b }: Item): boolean =>
  a.code !== undefined && b.code !== undefined && compareCodes(a.code, b.code, false) === 'doubt';

export function factFindings(index: number, context: FactContext): Draft[] {
  const { segments } = context;
  const items = context.items[index]!;
  const findings = new FactFindings(index, context.dates);
  for (const { a, b, ...remark } of [...clashesIn(index, context), ...misreadMarks(items), ...exchangesWithin(items, context)]) {
    if (!findings.has(a) && !findings.has(b)) findings.changed(a, b, remark);
  }
  for (const { phone, loose, side } of brokenPhones(items)) {
    if (findings.has(phone) || loose.some((item) => findings.has(item))) continue;
    const away = opposite(side);
    const { mention, segment } = loose[0]!;
    const { end } = loose.at(-1)!.mention;
    mention.measured = { text: segments[away][segment]!.text.slice(mention.start, end), start: mention.start, end };
    if (side === 'original') findings.changed(phone, loose[0]!, { measured: true });
    else findings.changed(loose[0]!, phone, { measured: true });
    for (const item of loose.slice(1)) findings.extend(item, phone, away);
  }
  const isWanted = (item: Item): boolean => item.state === 'open' && item.atom.firm && !findings.has(item);

  for (const a of lengthsIn(items.original)) {
    for (const b of lengthsIn(items.other)) {
      const all = [...a.items, ...b.items];
      if (!all.some(isWanted) || all.some((item) => findings.has(item) || (item.state === 'matched' && item.atom.firm))) continue;
      if (!sameDuration(a.value, a.unit, b.value, b.unit)) continue;
      findings.changed(a.items[0]!, b.items[0]!, { note: 'likely-conversion', measured: true });
      for (const more of a.items.slice(1)) findings.extend(more, a.items[0]!, 'original');
      for (const more of b.items.slice(1)) findings.extend(more, b.items[0]!, 'other');
    }
  }

  const [missing, added] = [items.original.filter(isWanted), items.other.filter(isWanted)];
  if (missing.length === 0 && added.length === 0) {
    const replaced = replacedWithin(items, context, findings);
    if (replaced) findings.changed(...replaced, { strength: 'weak' });
    return [...findings.drafts, ...smallNumbers(index, context, findings)];
  }
  // An open item without an open partner may have replaced one of several
  // equal values, or a value that a tolerance let pass.
  const candidates = (side: SideName, openItems: Item[]): Item[] => [
    ...openItems,
    ...items[side].filter(
      (item) => item.atom.known && !item.mention.label && !openItems.includes(item) && !findings.has(item) && (item.spare || item.state !== 'matched'),
    ),
  ];
  const options: { a: Item; b: Item; score: number; remark: Remark }[] = [];
  for (const a of candidates('original', missing)) {
    for (const b of candidates('other', added)) {
      if (!missing.includes(a) && !added.includes(b)) continue;
      const score = likeness(a, b, segments);
      if (score < 0) continue;
      if (isConverted(a, b, context)) options.push({ a, b, score: score + 5, remark: { note: 'likely-conversion' } });
      else options.push({ a, b, score, remark: isDoubtfulCode(a, b) ? { strength: 'weak' } : {} });
    }
  }
  options.sort((p, q) => q.score - p.score);
  const used = new Set<Item>();
  for (const { a, b, remark } of options) {
    if (used.has(a) || used.has(b)) continue;
    used.add(a).add(b);
    findings.changed(a, b, remark);
  }
  const wordNote = (side: SideName): FindingNote | undefined => {
    const unexplained = (item: Item): boolean =>
      !item.atom.known && item.atom.type === 'figure' && item.state === 'open' && !isTrivial(item.atom);
    return items[side].some(unexplained) ? 'may-be-in-words' : undefined;
  };
  // '45 miles (72 km)' may keep only the 72, and 'half an inch' has no figure.
  const convertedFrom = (side: SideName, item: Item): Item | undefined =>
    items[opposite(side)].find((other) => (side === 'original' ? isConverted(item, other, context) : isConverted(other, item, context)));
  for (const [side, list] of [['original', missing], ['other', added]] as const) {
    for (const item of list) {
      if (used.has(item)) continue;
      const partner = convertedFrom(side, item);
      // The second figure of '6 ft 2' belongs to the same height.
      if (partner && findings.extend(item, partner, side)) continue;
      findings.alone(item, side, partner ? 'likely-conversion' : wordNote(opposite(side)));
    }
  }
  return [...findings.drafts, ...smallNumbers(index, context, findings)];
}

/**
 * '4 tablets 4 times a day for 2 weeks' for '2 tablets 4 times a day for 2
 * weeks'. Every figure has an equal one on the other side, and only their
 * number shows that one took the place of another. The likeliest two are named.
 */
function replacedWithin(items: Items, context: FactContext, known: FactFindings): [Item, Item] | undefined {
  let best: { pair: [Item, Item]; score: number } | undefined;
  const added = surplusOf(items, 'other');
  for (const a of surplusOf(items, 'original')) {
    for (const b of added) {
      // Whoever mistypes a figure keeps what it counts, so '10 miles (16 km)' on one side only is no such slip.
      if (known.has(a) || known.has(b) || a.mention.kind !== b.mention.kind || !unitsFit(a.atom.units, b.atom.units, context.rewrite) || isConverted(a, b, context)) continue;
      const score = likeness(a, b, context.segments);
      if (score >= 0 && (!best || score > best.score)) best = { pair: [a, b], score };
    }
  }
  return best?.pair;
}

// Half, one and two in words ---------------------------------------------------------

const firstWords = (text: string, count: number): string[] =>
  (text.toLowerCase().match(/[\p{L}\p{M}']+/gu) ?? []).slice(0, count).map((word) => word.slice(0, 5));

/** 'Half-term', 'half price' and 'Half Moon Lane' measure nothing. 'HALF A TABLET' does. */
const HALF_NAME = /^[\s-](?:term|time|price|board|way|day closing|brother|sister|marathon)\b/i;
const HALF_PLACE = /^\s\p{Lu}\p{Ll}/u;
const HALF_OF_PERIOD = /\b(?:first|second|other|last|latter)\s$/i;
/** 'Cut it in half', 'córtelo en dos'. */
const INTO_PARTS = /(?<!\p{L})(?:in|into|en|em|na|în|на)\s$/iu;
/** What stands between the numbers of 'one patient in two', 'una de cada dos' and 'une sur deux'. */
const OUT_OF = /^(?:\s\p{L}+)?\s(?:(?:in|out of|en|em|în|na|sur|su|de|din|із|з|من)(?:\s(?:every|each|cada|كل))?|of\s(?:every|each))\s$/iu;
/** 'Un medio de pago' is a means and 'la espera media es' an average, where 'medio comprimido' is a half. */
const MEANS_OR_MEAN = /^(?:medi[oa]s?|mei[oa]s?|mezz[oa])$/iu;
const AFTER_ARTICLE = /(?<!\p{L})(?:el|la|l[oa]s|una?|il|[oa]s?|uma?|por|per|in|en|em)\s$/iu;
const BEFORE_NOUN = /^\s(?!(?:d[eio]l?|d[ao]s?|al?|alla|es?|[yéè])(?!\p{L}))\p{L}/iu;
const OF_A_THING = /^\s(?:an?|of|the|your|this|each)(?=\s)/i;

/** 'Do you need one by May?' */
const PRONOUN = /^(?:\s*(?:\p{P}|$)|\s(?:and|at|by|for|from|if|in|is|on|or|that|to|when|who|with)\b)/u;

/** 'A' and 'first' count nothing. */
const isCounted = ({ mention }: Item): boolean => !/^(?:an?|first\p{L}*|once|single)$/iu.test(mention.plain);

/**
 * 'One tablet' and 'two tablets', and either of them for 'half a tablet'. An
 * article and a 'both' come and go in translation, so there the difference is
 * only a hint.
 */
function smallNumbers(index: number, context: FactContext, known: FactFindings): Draft[] {
  const { items: all, pairs, segments, readings, rewrite, dates } = context;
  const textBeside = (side: SideName, { segment, mention }: Item): [before: string, after: string] => {
    const { text } = segments[side][segment]!;
    return [text.slice(0, mention.start), text.slice(mention.end)];
  };
  const measuresHalf = (side: SideName, item: Item): boolean => {
    if (!item.atom.half || /^halv/i.test(item.mention.plain)) return false;
    const [before, after] = textBeside(side, item);
    if (MEANS_OR_MEAN.test(item.mention.plain)) return !AFTER_ARTICLE.test(before) && BEFORE_NOUN.test(after);
    if (!/^half$/i.test(item.mention.plain)) return true;
    return !HALF_NAME.test(after) && !HALF_PLACE.test(after) && !HALF_OF_PERIOD.test(before) && (!INTO_PARTS.test(before) || OF_A_THING.test(after));
  };
  const counts = (side: SideName, value: 0.5 | 1 | 2): Item[] =>
    all[index]![side].filter((item) => {
      const { atom, state } = item;
      if (atom.digits || atom.type !== 'figure' || state === 'matched') return false;
      if (value === 0.5) return measuresHalf(side, item);
      if (value === 2) return atom.known && atom.values[0] === 2;
      return atom.values[0] === 1 && atom.values.length === 1 && isCounted(item);
    });
  const hasNear = (side: SideName, value: number): boolean =>
    neighboursOf(index, pairs).some((near) => all[near]![side].some(({ atom }) => atom.type === 'figure' && atom.values.includes(value)));
  // 'One in two' is a half, and what is cut in two is cut in half. 'Half an hour' is neither.
  const isShare = (side: SideName, two: Item, half: Item): boolean => {
    if (half.atom.values[0] !== 50) return false;
    const [before, after] = textBeside(side, two);
    const isBefore = ({ segment, mention }: Item): boolean =>
      segment === two.segment && mention.end <= two.mention.start && OUT_OF.test(before.slice(mention.end));
    return (INTO_PARTS.test(before) && /^\s*(?:\p{P}|$|and\b)/u.test(after)) || onesIn(side).some(isBefore);
  };
  // A translation may turn 'a' into 'one', so articles count there too.
  const onesIn = (side: SideName): Item[] =>
    all[index]![side].filter((item) => {
      const { atom, mention } = item;
      return atom.type === 'figure' && atom.code === undefined && mention.kind === 'number' && !mention.label &&
        atom.values.length === 1 && atom.values[0] === 1 && (!rewrite || isCounted(item));
    });
  const nounAfter = (side: SideName, item: Item): string | undefined => {
    if (/hour$/i.test(item.mention.plain)) return 'hour';
    return firstWords(textBeside(side, item)[1].replace(OF_A_THING, '').replace(OF_A_THING, ''), 1)[0];
  };
  // A half can also stand as '½' or '50%', or in a form that the lists lack.
  const holdsHalf = (side: SideName, at: number): boolean =>
    (!rewrite && pairs[at]![side].some((id) => readings[side][id]!.mayHoldHalf !== false)) ||
    all[at]![side].some(({ atom, state }) => atom.type === 'figure' && state !== 'matched' && (atom.values.includes(0.5) || atom.values.includes(50)));
  // A sentence beside this one that holds a half on both sides answers itself.
  const mayHoldHalf = (side: SideName): boolean =>
    holdsHalf(side, index) || neighboursOf(index, pairs).some((near) => holdsHalf(side, near) && !holdsHalf(opposite(side), near));
  const isShort = (a: Item, b: Item): boolean =>
    segments.original[a.segment]!.text.length < SHORT && segments.other[b.segment]!.text.length < SHORT;
  const findings = new FactFindings(index, dates);
  for (const [first, second] of [[1, 2], [2, 1], [0.5, 2], [2, 0.5]] as const) {
    if ((first === 0.5 && mayHoldHalf('other')) || (second === 0.5 && mayHoldHalf('original'))) continue;
    for (const a of counts('original', first)) {
      for (const b of counts('other', second)) {
        if ([a, b].some((item) => known.has(item) || findings.has(item)) || hasNear('other', first)) continue;
        if ((first === 0.5 && isShare('other', b, a)) || (second === 0.5 && isShare('original', a, b))) continue;
        const [noun, otherNoun] = [a, b].map((item, at) => firstWords(segments[at === 0 ? 'original' : 'other'][item.segment]!.text.slice(item.mention.end), 1)[0]);
        const sameNoun = (noun !== undefined && noun.slice(0, 4) === otherNoun?.slice(0, 4)) || first === 0.5 || second === 0.5;
        if (rewrite ? sameNoun : isShort(a, b)) {
          findings.changed(a, b, { strength: rewrite ? 'strong' : 'weak' });
        }
      }
    }
  }
  for (const side of ['original', 'other'] as const) {
    const away = opposite(side);
    const half = counts(side, 0.5).find((item) => !known.has(item) && !findings.has(item));
    // '6 months' or 'one in two' may be another way to write the half.
    const isElsewhere = all[index]![away].some(({ atom, state }) => atom.type === 'figure' && state !== 'matched' && atom.values[0] !== 1);
    if (!half || isElsewhere || mayHoldHalf(away)) continue;
    const ones = onesIn(away);
    // The 'one' of 'cut the tablet in half and take one piece' has its own partner, and that of 'one half' belongs to the half.
    const own = onesIn(side).filter(({ segment, mention }) =>
      segment !== half.segment || Math.max(mention.from, half.mention.from) - Math.min(mention.to, half.mention.to) > 4);
    if (ones.length <= own.length) continue;
    const one = ones.find((item) => isCounted(item) && !known.has(item) && !findings.has(item) &&
      (rewrite ? nounAfter(away, item) === nounAfter(side, half) : !/^one$/i.test(item.mention.plain) || !PRONOUN.test(textBeside(away, item)[1])));
    if (!one) continue;
    const [a, b] = side === 'original' ? [half, one] : [one, half];
    if (rewrite || isShort(a, b)) findings.changed(a, b, { strength: rewrite ? 'strong' : 'weak' });
  }
  return findings.drafts;
}

/** In a long sentence 'one' is more often a pronoun than a number. */
const SHORT = 90;

// Values that changed places within one passage --------------------------------

/**
 * '2 white tablets and 4 red tablets' for '4 white tablets and 2 red tablets'.
 * Only the words beside the figures can show this, so it needs one language.
 */
function exchangesWithin({ original }: Items, { segments, rewrite }: FactContext): Clash[] {
  if (!rewrite) return [];
  const beside = (item: Item, side: SideName): { before: string; after: string } => {
    const { text } = segments[side][item.segment]!;
    const words = text.slice(0, item.mention.start).toLowerCase().match(/[\p{L}\p{M}']+/gu) ?? [];
    return { before: words.slice(-2).join(' '), after: firstWords(text.slice(item.mention.measured?.end ?? item.mention.end), 2).join(' ') };
  };
  const matched = original.flatMap((a) => {
    const b = a.partner;
    if (!b || !a.atom.firm || a.partners > 1 || b.partners > 1) return [];
    return [{ a, b, here: beside(a, 'original'), there: beside(b, 'other') }];
  });
  const clashes: Clash[] = [];
  matched.forEach((one, index) => {
    for (const two of matched.slice(index + 1)) {
      const places = (['before', 'after'] as const).filter((place) => one.here[place] !== '' && two.here[place] !== '' && one.here[place] !== two.here[place]);
      // In '4 red tablets and 2 white tablets' each figure took its noun along.
      const swapped = places.some((place) => one.there[place] === two.here[place] && two.there[place] === one.here[place]) &&
        !places.some((place) => one.there[place] === one.here[place]);
      if (!swapped || one.a.mention.kind !== two.a.mention.kind || one.a.mention === two.a.mention) continue;
      clashes.push({ a: one.a, b: two.b, note: 'places-exchanged', strength: 'strong' }, { a: two.a, b: one.b, note: 'places-exchanged', strength: 'strong' });
    }
  });
  return clashes;
}

// Days of the week -------------------------------------------------------------

/** Only two named days that differ count, since many a translation leaves the day out. */
export function weekdayFindings({ pairs, readings, dates }: Pick<FactContext, 'pairs' | 'readings' | 'dates'>): Draft[] {
  const named = pairs.map((pair) => {
    const on = (side: SideName) => pair[side].flatMap((id) => readings[side][id]!.weekdays.map(({ day, fact }) => ({ day, fact, segment: id })));
    return { original: on('original'), other: on('other') };
  });
  return named.flatMap((days, index): Draft[] => {
    const holds = (side: SideName, day: number): boolean =>
      [index, ...neighboursOf(index, pairs)].some((at) => named[at]![side].some((other) => other.day === day));
    const missing = days.original.filter(({ day }) => !holds('other', day));
    const added = days.other.filter(({ day }) => !holds('original', day));
    if (missing.length === 0 || added.length === 0) return [];
    return [{
      check: dates, change: 'changed', strength: 'strong', basis: 'rules', pair: index, note: 'weekday-differs',
      original: missing.map(({ segment, fact }) => span(segment, fact)), other: added.map(({ segment, fact }) => span(segment, fact)),
      originalValue: missing.map(({ fact }) => fact.text).join(', '), otherValue: added.map(({ fact }) => fact.text).join(', '),
    }];
  });
}

// Links ----------------------------------------------------------------------

interface Address {
  segment: number;
  mention: Mention;
}

function addressesOf(segments: number[], readings: Reading[]): Address[] {
  return segments.flatMap((segment) =>
    readings[segment]!.mentions
      .filter((mention) => mention.kind === 'link' || mention.kind === 'email')
      .map((mention) => ({ segment, mention })),
  );
}

const LONGEST_COMPARED = 200;

function addressDistance(a: Address, b: Address): number {
  const [x, y] = [a.mention.value.slice(0, LONGEST_COMPARED), b.mention.value.slice(0, LONGEST_COMPARED)];
  return editDistance(x, y) / Math.max(1, x.length, y.length) + (a.mention.kind === b.mention.kind ? 0 : 1);
}

export function linkFindings(pairs: Pair[], readings: Record<SideName, Reading[]>): Draft[] {
  const drafts: Draft[] = [];
  const unmatched = pairs.map((pair): Record<SideName, Address[]> => {
    const [original, other] = [addressesOf(pair.original, readings.original), addressesOf(pair.other, readings.other)];
    const keep = (mine: Address[], theirs: Address[]): Address[] =>
      mine.filter((a) => !theirs.some((b) => b.mention.value === a.mention.value));
    return { original: keep(original, other), other: keep(other, original) };
  });
  // A link that only moved to another sentence is not lost, however far it went.
  const valuesOn = (side: SideName): Set<string> =>
    new Set(unmatched.flatMap((addresses) => addresses[side].map(({ mention }) => mention.value)));
  const [inOriginal, inOther] = [valuesOn('original'), valuesOn('other')];

  unmatched.forEach((addresses, pair) => {
    const missing = addresses.original.filter(({ mention }) => !inOther.has(mention.value));
    const added = addresses.other.filter(({ mention }) => !inOriginal.has(mention.value));
    const options = missing.flatMap((a) => added.map((b) => ({ a, b, distance: addressDistance(a, b) })));
    options.sort((p, q) => p.distance - q.distance);
    const used = new Set<Address>();
    for (const { a, b } of options) {
      if (used.has(a) || used.has(b)) continue;
      used.add(a).add(b);
      drafts.push({
        check: 'link', change: 'changed', strength: 'strong', basis: 'rules', pair,
        original: [span(a.segment, a.mention)], other: [span(b.segment, b.mention)],
        originalValue: a.mention.text, otherValue: b.mention.text,
      });
    }
    const alone = (side: SideName, list: Address[]): void => {
      const byValue = new Map<string, Address[]>();
      for (const address of list) {
        if (!used.has(address)) byValue.set(address.mention.value, [...(byValue.get(address.mention.value) ?? []), address]);
      }
      for (const same of byValue.values()) {
        const spans = same.map((address) => span(address.segment, address.mention));
        drafts.push(oneSided('link', side, pair, spans, same[0]!.mention.text));
      }
    };
    alone('original', missing);
    alone('other', added);
  });
  return drafts;
}
