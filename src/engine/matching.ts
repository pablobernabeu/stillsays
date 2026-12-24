/** Decides which figures, dates and times of two paired passages agree. */
import type { Pair } from './types.ts';
import type { Atom, Mention, Reading } from './facts.ts';
import { sameValue } from './figures.ts';
import { compareCodes, samePhone } from './read-addresses.ts';

export type SideName = 'original' | 'other';

export const opposite = (side: SideName): SideName => (side === 'original' ? 'other' : 'original');

/** One comparable part of a fact, with what became of it. */
export interface Item {
  segment: number;
  mention: Mention;
  atom: Atom;
  /** 'matched' by an equal value, 'excused' by a tolerance, or 'open'. */
  state: 'open' | 'excused' | 'matched';
  /** The first equal value in the same pair, and how many there are. */
  partner?: Item;
  partners: number;
  /** One of several equal values that outnumber their partners. */
  spare: boolean;
  /** The value changed places with one in the next passage. */
  exchanged: boolean;
  scalesKnown: boolean;
  /** Another figure nearby has a multiplier that may hold for this one too: '2.9, 2.8 and 2.5 million'. */
  sharedScale: boolean;
}

export type Items = Record<SideName, Item[]>;

/** Multipliers that a language without a word list may spell out unseen. */
const UNSEEN_SCALES = [1e2, 1e3, 1e5, 1e6, 1e7, 1e9];

const HALF_DAY = 720;

const scaledAlike = (a: Item, b: Item): boolean =>
  !b.scalesKnown &&
  a.atom.values.some((value) =>
    b.atom.values.some((other) => other !== 0 && UNSEEN_SCALES.some((scale) => sameValue(value, other * scale))),
  );

/** 'One and a half' for 1.5. */
const isHalf = (a: Atom, b: Atom): boolean => !b.known && b.values.includes(50) && a.values.some((value) => value % 1 === 0.5);

/** The values that an atom may have beside another. 'A quarter' is never 4 per cent. */
function valuesBeside({ values, known }: Atom, { units }: Atom): number[] {
  if (known || values.length === 1 || !units.includes('percent')) return values;
  const shares = values.filter((value) => value >= 10);
  return shares.length > 0 ? shares : values;
}

/** Judges references, in which letters count. Undefined where the figures alone decide. */
function codesAgree(a: Item, b: Item, rewrite: boolean): Item['state'] | undefined {
  const [x, y] = [a.atom.code, b.atom.code];
  if (x !== undefined && y !== undefined) return compareCodes(x, y, rewrite) === 'same' ? 'matched' : 'open';
  const [code, figure] = x === undefined ? [y, a] : [x, b];
  if (code === undefined) return undefined;
  // A postcode says nothing about the day of a month.
  if (figure.mention.kind === 'date') return 'open';
  // Another script may write the letters of 'P45' in its own way.
  return rewrite && /^\d+$/.test(figure.mention.value) ? 'open' : undefined;
}

const isArticle = ({ known, digits, values }: Atom): boolean => !known && !digits && values[0] === 1;

function figuresAgree(a: Item, b: Item, rewrite: boolean): Item['state'] {
  const [x, y] = [a.atom, b.atom];
  if (a.mention.kind === 'phone' && b.mention.kind === 'phone') return samePhone(a.mention.plain, b.mention.plain) ? 'matched' : 'open';
  const verdict = codesAgree(a, b, rewrite);
  if (verdict) return verdict;
  // The 'a' of 'a week' can stand for one week, but not for one tablet or the first day of a month.
  if ((isArticle(x) || isArticle(y)) && !x.units.some((unit) => y.units.includes(unit))) return 'open';
  const others = valuesBeside(y, x);
  if (valuesBeside(x, y).some((value) => others.some((other) => sameValue(value, other)))) return 'matched';
  if (scaledAlike(a, b) || scaledAlike(b, a)) return 'excused';
  if (a.sharedScale && y.unscaled.some((value) => x.values.includes(value))) return 'excused';
  if (b.sharedScale && x.unscaled.some((value) => y.values.includes(value))) return 'excused';
  return isHalf(x, y) || isHalf(y, x) ? 'excused' : 'open';
}

function clocksAgree(x: Atom, y: Atom): Item['state'] {
  const [a, b] = [x.values[0] ?? -1, y.values[0] ?? -2];
  if (a === b) return 'matched';
  return !(x.exact && y.exact) && a % HALF_DAY === b % HALF_DAY ? 'matched' : 'open';
}

function clockAndFigure(clock: Atom, figure: Atom): Item['state'] {
  const minutes = clock.values[0] ?? 0;
  if (figure.clock !== undefined && figure.clock % HALF_DAY === minutes % HALF_DAY) return 'matched';
  if (figure.units.length > 0 && !figure.units.includes('hour')) return 'open';
  const sameHour = (value: number): boolean =>
    Number.isInteger(value) && value <= 24 && (value * 60) % HALF_DAY === minutes % HALF_DAY;
  return minutes % 60 === 0 && figure.values.some(sameHour) ? 'matched' : 'open';
}

function monthAndFigure(month: Atom, figure: Item): Item['state'] {
  // The day of another date is no month, though '6月' may be one.
  if (!figure.atom.digits || figure.mention.atoms.some((atom) => atom.type === 'month') || figure.atom.code !== undefined) return 'open';
  return figure.atom.values.some((value) => value === month.values[0]) ? 'excused' : 'open';
}

export function agree(a: Item, b: Item, rewrite: boolean): Item['state'] {
  const [x, y] = [a.atom, b.atom];
  if (x.type === 'figure') {
    if (y.type === 'figure') return figuresAgree(a, b, rewrite);
    return y.type === 'clock' ? clockAndFigure(y, x) : monthAndFigure(y, a);
  }
  if (y.type === 'figure') return x.type === 'clock' ? clockAndFigure(x, y) : monthAndFigure(x, b);
  if (x.type !== y.type) return 'open';
  return x.type === 'clock' ? clocksAgree(x, y) : x.values[0] === y.values[0] ? 'matched' : 'open';
}

export function itemsOf(segments: number[], readings: Reading[]): Item[] {
  return segments.flatMap((id) => {
    const { mentions, scalesKnown } = readings[id]!;
    const scaled = mentions.some((mention) => mention.atoms.some((atom) => atom.unscaled.length > 0));
    return mentions.flatMap((shared) => {
      // Two passages with the same words share one reading, and each needs mentions of its own.
      const mention = { ...shared };
      return mention.atoms.map((atom): Item => ({
        segment: id, mention, atom, state: 'open', partners: 0, spare: false, exchanged: false, scalesKnown,
        sharedScale: scaled && atom.digits && atom.unscaled.length === 0,
      }));
    });
  });
}

/** 1 and 0 become an article or a 'no' too often to count as missing. */
export const isTrivial = (atom: Atom): boolean =>
  atom.type === 'figure' && atom.code === undefined && atom.values.some((value) => value === 0 || value === 1);

/** Farthest that two figures may stand from each other and still be read as one. */
const CLOSE = 25;

const isClose = (a: Item, b: Item): boolean =>
  a.segment === b.segment && Math.max(a.mention.from, b.mention.from) - Math.min(a.mention.to, b.mention.to) <= CLOSE;

/** '7.55' and '7 ... 55' hold the same figures, as do '2,1968' and '2, 1968'. */
function matchSplit(items: Item[], others: Item[]): void {
  for (const item of items) {
    if (item.state === 'matched' || item.atom.split.length < 2) continue;
    const partners = item.atom.split.map((part) =>
      others.find((other) => other.atom.type === 'figure' && other.atom.code === undefined && other.atom.values.some((value) => sameValue(value, part))),
    );
    if (!partners.every((partner) => partner !== undefined) || !partners.every((partner) => isClose(partner, partners[0]!))) continue;
    item.state = 'matched';
    for (const partner of partners) partner.state = 'matched';
  }
}

const groupsOf = (text: string): string[] => text.match(/\d+/g) ?? [];

/**
 * A telephone number may be written in loose groups. `turned` says that the
 * groups may also stand in exactly the reverse order, as a right-to-left
 * layout can leave them. In any other order they make another number.
 */
function matchPhones(items: Item[], others: Item[], turned: boolean): void {
  for (const item of items) {
    if (item.mention.kind !== 'phone' || item.state === 'matched') continue;
    const { plain } = item.mention;
    const makesUp = (parts: Item[]): boolean => {
      const found = parts.flatMap(({ mention }) => groupsOf(mention.plain));
      return samePhone(found.join(''), plain) || (turned && found.reverse().join(' ') === groupsOf(plain).join(' '));
    };
    const loose = others.filter(({ atom, mention, state }) =>
      atom.type === 'figure' && state !== 'matched' && groupsOf(mention.plain).length > 0 &&
      (mention.kind === 'phone' || groupsOf(mention.plain).every((group) => item.mention.value.includes(group))));
    // The sentence may hold another number too, so the figures that stand together are tried first.
    const runs = loose.flatMap((_, at) => groupsOf(plain).map((_, more) => loose.slice(at, at + more + 1)));
    const parts = [...runs, loose].find(makesUp);
    if (!parts) continue;
    item.state = 'matched';
    for (const other of parts) other.state = 'matched';
  }
}

/** '1 in 5' and '9 out of 10' say the same as '20%' and '90%'. */
function matchShares(items: Item[], others: Item[]): void {
  for (const item of items) {
    if (item.state !== 'open' || !item.atom.units.includes('percent')) continue;
    const percent = item.atom.values[0] ?? 0;
    const counts = others.filter(({ atom }) => atom.type === 'figure' && atom.units.length === 0 && Number.isInteger(atom.values[0]));
    const isShare = (part: Item, whole: Item): boolean => {
      const [n, m] = [part.atom.values[0] ?? 0, whole.atom.values[0] ?? 0];
      return n > 0 && n < m && m <= 1000 && part.mention.from < whole.mention.from && isClose(part, whole) && Math.abs((100 * n) / m - percent) <= 0.5;
    };
    const whole = counts.find((candidate) => counts.some((part) => isShare(part, candidate)));
    const part = whole && counts.find((candidate) => isShare(candidate, whole));
    if (!whole || !part) continue;
    item.state = whole.state = part.state = 'matched';
  }
}

/** `turned` says that a right-to-left layout may have turned round the groups of a telephone number. */
export function matchWithin({ original, other }: Items, rewrite: boolean, turned: boolean): void {
  const meet = (a: Item, b: Item): void => {
    a.state = 'matched';
    a.partner ??= b;
    a.partners += 1;
  };
  const tolerated: [Item, Item][] = [];
  for (const a of original) {
    for (const b of other) {
      const state = agree(a, b, rewrite);
      if (state === 'matched') {
        meet(a, b);
        meet(b, a);
      } else if (state === 'excused') {
        tolerated.push([a, b]);
      }
    }
  }
  for (const pair of tolerated) {
    // The 8 of 'eight points' that the other side has too does not stand for August.
    const asMonth = pair.find(({ atom }) => atom.type === 'figure');
    if (asMonth?.state === 'matched' && pair.some(({ atom }) => atom.type === 'month')) continue;
    for (const item of pair) if (item.state === 'open') item.state = 'excused';
  }
  for (const item of [...original, ...other]) item.spare = item.partner !== undefined && item.partner.partners > item.partners;
  for (const [items, others] of [[original, other], [other, original]] as const) {
    matchSplit(items, others);
    matchPhones(items, others, turned);
    matchShares(items, others);
  }
  for (const [items, others] of [[original, other], [other, original]] as const) {
    // In '1-1' for '1-0' the surplus 1 shows that the 0 was replaced.
    const replaced = others.some((item) => item.spare && item.atom.digits && item.atom.type === 'figure');
    for (const item of items) {
      if (item.state === 'open' && isTrivial(item.atom) && !(replaced && item.atom.digits)) item.state = 'excused';
    }
  }
}

/** Pairs on either side of one, looking past a passage that has no partner. */
export function neighboursOf(index: number, pairs: Pair[]): number[] {
  const found: number[] = [];
  for (const step of [-1, 1]) {
    for (let at = index + step, seen = 0; at >= 0 && at < pairs.length && seen < 3; at += step, seen += 1) {
      found.push(at);
      const pair = pairs[at]!;
      if (pair.original.length > 0 && pair.other.length > 0) break;
    }
  }
  return found;
}

const isOpen = (item: Item): boolean => item.state === 'open' && item.atom.firm;

/**
 * Facts often move to the sentence before or after. Such a fact is not lost,
 * unless the two sentences hold each other's: then the values changed places.
 */
export function matchNeighbours(all: Items[], pairs: Pair[], rewrite: boolean): void {
  all.forEach((items, index) => {
    for (const side of ['original', 'other'] as const) {
      for (const item of items[side]) {
        if (!isOpen(item) || item.exchanged) continue;
        for (const near of neighboursOf(index, pairs)) {
          const partner = all[near]?.[opposite(side)].find(
            (other) => ((other.state === 'open' && !other.exchanged) || other.spare) && agree(item, other, rewrite) === 'matched',
          );
          if (!partner) continue;
          const exchange = isOpen(partner) ? exchangeOf(item, items[opposite(side)], all[near]![side], rewrite) : undefined;
          if (exchange) {
            for (const moved of [item, partner, ...exchange]) moved.exchanged = true;
            break;
          }
          item.state = partner.state = 'matched';
          partner.spare = false;
          break;
        }
      }
    }
  });
}

/** The two values that went the other way when an item moved to the next passage. */
function exchangeOf(item: Item, beside: Item[], away: Item[], rewrite: boolean): [Item, Item] | undefined {
  for (const here of beside) {
    if (!isOpen(here) || here.atom.type !== item.atom.type || here.mention.kind !== item.mention.kind) continue;
    const there = away.find((other) => isOpen(other) && agree(here, other, rewrite) === 'matched');
    if (there) return [here, there];
  }
  return undefined;
}

/**
 * Figures, dates and times in digits that one side of a pair holds more often
 * than the other side can answer, in digits or in words. The 2 of '2 nurses'
 * may answer '2pm' as well, so all the values that agree are counted together.
 */
export function surplusOf(items: Items, side: SideName): Item[] {
  const isLeft = ({ spare, atom, mention }: Item): boolean => spare && atom.digits && atom.firm && !mention.label;
  return items[side].filter((item) => {
    if (!isLeft(item)) return false;
    const alike = items[side].filter((other) => isLeft(other) && other.partner === item.partner);
    const answers = items[opposite(side)].filter(
      ({ atom, partner }) => partner === item.partner!.partner || (atom.type === item.atom.type && atom.values.some((value) => item.atom.values.includes(value))),
    );
    return alike.length > answers.length;
  });
}

export function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const swap = (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, swap));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}
