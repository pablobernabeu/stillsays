/** Reads times of day, in figures and as they are spoken. */
import { atom } from './extractor.ts';
import type { Extractor, Mention } from './extractor.ts';
import { plain } from './lexicon/index.ts';

const TWELVE_HOUR = /(?<![\d.,:/])(\d{1,2})(?:[.:](\d{2})(?::\d{2})?)?\s?([ap])(?:\.\s?m\.?|m)(?![\p{L}\p{M}\d])/giu;
/** The first time of '2-4pm' and '9.30 to 11.30am', which leaves its half of the day to the second. */
const RANGE_START =
  /(?<![\d.,:/£$€-])(\d{1,2})(?:[.:](\d{2}))?\s?(?:[-–—]|to|and|until|till)\s?(?=(\d{1,2})(?:[.:]\d{2})?\s?([ap])(?:\.\s?m|m)(?![\p{L}\d]))/giu;
const COLON = /(?<![\d.,:/-])([01]?\d|2[0-4]):([0-5]\d)(?::[0-5]\d)?(?![\d:])/g;
const LETTER_H = /(?<![\d.,:/\p{L}])([01]?\d|2[0-4])\s?h(?:\s?([0-5]\d)(?:\s?min)?)?(?![\p{L}\d])/giu;
/** '17.30' could be any number, so a word for the hour must come first. */
const FULL_STOP = /(?<=(?<!\p{L})(?:godz\.?|godzin\p{L}*|saat|ore|ora|orele|alle|dalle|kl\.?)\s)([01]?\d|2[0-3])\.([0-5]\d)(?![\p{L}\d%]|[.,]\d|\s?%)/giu;
/**
 * '0900', where the word after it or the other end of the range shows that it
 * is a time. One end has to begin with 0, because '1918-1919' is a pair of years.
 */
const FOUR_FIGURES = /(?<![\p{L}\d.,:/£$€-])([01]\d|2[0-4])([0-5]\d)(?=\s?(?:hours|hrs|h|GMT|UTC|BST|CET)(?![\p{L}\d])|(?<=0\d{3})\s?(?:[-–—]|to|until|and)\s?(?:[01]\d|2[0-4])[0-5]\d(?![\p{L}\d]|[.,:/]\d)|\s?(?:[-–—]|to|until|and)\s?(?:0\d[0-5]\d(?![\p{L}\d]|[.,:/]\d)|(?:[01]\d|2[0-4])[0-5]\d\s?(?:hours|hrs)\b))/giu;
const FOUR_FIGURES_END = /(?<=(?<!\d)0\d[0-5]\d\s?(?:[-–—]|to|until|and)\s?)([01]\d|2[0-4])([0-5]\d)(?![\p{L}\d]|[.,:/]\d)/giu;
/**
 * '14³⁰', as some printed notices write 14:30, in Polish for instance. The
 * same form can be a power, a price or a figure with the number of a note.
 */
const RAISED = /(?<![\p{L}\p{N}.,:/])([01]?\d|2[0-4])([⁰¹²³⁴⁵][⁰¹²³⁴⁵⁶⁷⁸⁹])(?!\p{N})/gu;
const RAISED_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const HOUR_BEFORE = /(?<!\p{L})(?:godz\.?|godzin\p{L}*|годин\p{L}*|saat|ore|ora|orele|alle|dalle|kl\.?)\s$/iu;
const HOUR_AFTER = /^\s?(?:uhr|hod|val|год)(?!\p{L})/iu;
const HOURS_JOINED = /^\s?(?:[-–—]|\p{L}{1,4}|până la)\s?$/u;
const PRICE_BEFORE = /\p{Sc}\s?$/u;
const PRICE_AFTER =
  /^\s?(?:\p{Sc}|(?:zł|złot\p{L}*|funt\p{L}*|lei|lir\p{L}*|Kč|korun\p{L}*|Ft|forint\p{L}*|euro|pfund|лв|лев\p{L}*|грн|грив\p{L}*|руб\p{L}*|фунт\p{L}*|EUR|PLN|RON|CZK|HUF)(?!\p{L}))/iu;
/** Words after which '17h' is a time of day and not a length of time. */
const H_LEAD = /(?:^|\s)(?:à|às|vers|dès|as|las|les|alle|pelas)\s+$/iu;

const DAY = 1440;
const HALF_DAY = 720;

const pad = (value: number): string => String(value).padStart(2, '0');
const clockText = (minutes: number): string => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

export function readTimes(x: Extractor): void {
  const add = (start: number, end: number, hour: number, minute: number, exact: boolean): void => {
    const minutes = (hour % 24) * 60 + minute;
    x.add('time', start, end, clockText(minutes), [
      atom('clock', [minutes], { exact, split: minute === 0 ? [hour] : [hour, minute] }),
    ]);
  };
  for (const match of x.text.matchAll(TWELVE_HOUR)) {
    const hour = Number(match[1]);
    const minute = Number(match[2] ?? 0);
    const end = match.index + match[0].length;
    if (hour > 23 || minute > 59 || !x.free(match.index, end)) continue;
    const afternoon = (match[3] ?? '').toLowerCase() === 'p';
    add(match.index, end, hour > 12 ? hour : (hour % 12) + (afternoon ? 12 : 0), minute, true);
  }
  for (const match of x.text.matchAll(RANGE_START)) {
    const [hour, minute, last] = [Number(match[1]), Number(match[2] ?? 0), Number(match[3]) % 12];
    const end = match.index + match[1]!.length + (match[2] === undefined ? 0 : match[2].length + 1);
    if (hour < 1 || hour > 12 || minute > 59 || !x.free(match.index, end)) continue;
    // '11-2pm' begins in the morning.
    const afternoon = (match[4]!.toLowerCase() === 'p') === (hour % 12 <= last);
    add(match.index, end, (hour % 12) + (afternoon ? 12 : 0), minute, false);
  }
  const twoParts = (pattern: RegExp, certain: boolean): void => {
    for (const match of x.text.matchAll(pattern)) {
      const [hour, minute] = [Number(match[1]), Number(match[2])];
      const end = match.index + match[0].length;
      // '00:30' can only be after midnight, while '2:30' may be in the afternoon.
      if (x.free(match.index, end)) add(match.index, end, hour, minute, certain || hour > 12 || hour === 0);
    }
  };
  twoParts(COLON, false);
  twoParts(FULL_STOP, false);
  if (x.lang === 'en') {
    twoParts(FOUR_FIGURES, true);
    twoParts(FOUR_FIGURES_END, true);
  }
  readRaised(x, add);
  for (const match of x.text.matchAll(LETTER_H)) {
    const end = match.index + match[0].length;
    if (!x.free(match.index, end)) continue;
    const spoken = match[2] !== undefined || H_LEAD.test(x.before(match.index));
    if (spoken) add(match.index, end, Number(match[1]), Number(match[2] ?? 0), Number(match[1]) > 12);
  }
}

/**
 * Reads '14³⁰' beside a word for the hour, or in a range such as '8³⁰–16³⁰'.
 * Without the word, a range needs two different hours, since '10¹⁰–10¹⁵' are
 * powers of ten.
 */
function readRaised(x: Extractor, add: (start: number, end: number, hour: number, minute: number, exact: boolean) => void): void {
  const times = Array.from(x.text.matchAll(RAISED), (match) => {
    const [start, end] = [match.index, match.index + match[0].length];
    return {
      start, end, hour: Number(match[1]), minute: Number(Array.from(match[2]!, (digit) => RAISED_DIGITS.indexOf(digit)).join('')),
      worded: HOUR_BEFORE.test(x.before(start)) || HOUR_AFTER.test(x.after(end)),
      priced: PRICE_BEFORE.test(x.before(start)) || PRICE_AFTER.test(x.after(end)),
    };
  });
  times.forEach((time, index) => {
    const inRange = [times[index - 1], times[index + 1]].some((other) => {
      if (!other || other.priced) return false;
      const [first, last] = other.start < time.start ? [other, time] : [time, other];
      const twoHours = first.hour !== last.hour && first.minute % 5 === 0 && last.minute % 5 === 0;
      return (other.worded || twoHours) && HOURS_JOINED.test(x.text.slice(first.end, last.start));
    });
    const { start, end, hour, minute, worded, priced } = time;
    if (!priced && (worded || inRange) && x.free(start, end)) add(start, end, hour, minute, hour > 12 || hour === 0);
  });
}

// Spoken times -----------------------------------------------------------------

/** The only figure of a mention, where it has just one and is no date, sum or reference. */
function plainFigure({ kind, atoms: [first, ...rest] }: Mention): NonNullable<Mention['atoms'][0]> | undefined {
  const plain = first !== undefined && rest.length === 0 && first.type === 'figure' && first.code === undefined;
  return plain && (kind === 'number' || kind === 'money') && first.values.length > 0 ? first : undefined;
}

/**
 * Adds halves and quarters to the number beside them: 'half past two',
 * 'las dos y media', 'ساڑھے تین', and also 'two and a half million'.
 */
export function readHalves(x: Extractor): void {
  const { halves = [], mayHaveHalf, unitAfter, scaleAfter, scaleOf } = x.lexicon ?? {};
  if (halves.length === 0 || !mayHaveHalf?.test(x.text)) return;
  for (const mention of [...x.mentions]) {
    const figure = plainFigure(mention);
    if (!figure || !x.mentions.includes(mention)) continue;
    const unit = unitAfter?.pattern.exec(x.after(mention.to));
    for (const { before, after, adds, clock } of halves) {
      const lead = before?.exec(x.before(mention.from));
      const places = [mention.to, ...(unit ? [mention.to + unit[0].length] : [])];
      const at = after && places.find((place) => after.test(x.after(place)));
      if (!lead && at === undefined) continue;
      const start = lead ? mention.from - lead[0].length : mention.from;
      let end = at === undefined ? mention.to : at + after!.exec(x.after(at))![0].length;
      // 'साढ़े तीन लाख' is three and a half lakh, and so is 'tres millones y medio' half a million more.
      let scale = figure.unscaled[0] ? (figure.values[0] ?? 0) / figure.unscaled[0] : 1;
      let factor = 1;
      if (scale === 1 && at !== undefined && scaleAfter) {
        scaleAfter.lastIndex = end;
        const multiplier = scaleAfter.exec(x.text);
        factor = scaleOf?.(multiplier?.[1] ?? '') ?? 1;
        if (multiplier && factor > 1) end += multiplier[0].length;
      }
      if (figure.units.length === 0 && unit && at !== undefined) figure.units = unitAfter?.finder.meaning(plain(unit[1]!)) ?? [];
      const hour = figure.values.find((value) => Number.isInteger(value) && value >= 1 && value <= 24);
      x.widen(mention, start, end);
      scale = Number.isFinite(scale) ? scale : 1;
      figure.values = figure.values.map((value) => (value + adds * scale) * factor);
      figure.known = true;
      figure.firm = mention.firm = figure.firm || clock === true;
      if (hour !== undefined && factor === 1) {
        const minutes = (Math.round((hour + adds) * 60) + DAY) % DAY;
        if (clock) {
          mention.atoms = [atom('clock', [minutes], { split: [Math.floor(minutes / 60), minutes % 60], digits: figure.digits })];
          Object.assign(mention, { kind: 'time', value: clockText(minutes) });
        } else {
          figure.clock = minutes;
        }
      }
      break;
    }
  }
}

/** 'At', 'a las', 'às' and the like, or a word for the hour. */
const HOUR_LEAD = /(?:^|\s)(?:\p{L}{1,3}|الساعة|alle|orele)\s+$/iu;

/**
 * Joins the minutes to an hour that is followed by a word such as Hindi 'बजकर':
 * 'সকাল ৭ টা ৫৫ মিনিট' is 7.55 in the morning.
 */
export function readMinutes(x: Extractor): void {
  const clock = x.lexicon?.dayParts?.clock;
  if (!clock) return;
  for (const mention of [...x.mentions]) {
    const hour = plainFigure(mention)?.values[0] ?? 0;
    const minutes = x.mentions.find(({ from }) => from > mention.to && from - mention.to <= 8);
    const figure = minutes && plainFigure(minutes);
    if (!minutes || !figure?.units.includes('minute') || !Number.isInteger(hour) || hour < 1 || hour > 24 || (figure.values[0] ?? 60) >= 60) continue;
    if (!clock.test(x.text.slice(mention.to, minutes.from))) continue;
    const value = (hour % 24) * 60 + figure.values[0]!;
    x.widen(mention, mention.from, minutes.unitEnd ?? minutes.to);
    mention.atoms = [atom('clock', [value], { exact: hour > 12, split: [hour, figure.values[0]!] })];
    Object.assign(mention, { kind: 'time', value: clockText(value), firm: true });
  }
}

/**
 * 'A las 9 de la noche' and 'सुबह 9 बजे' say which half of the day is meant.
 * Twelve o'clock is left alone, since languages differ over its half.
 */
export function readDayParts(x: Extractor): void {
  const parts = x.lexicon?.dayParts;
  if (!parts) return;
  for (const mention of x.mentions) {
    const [first] = mention.atoms;
    const isClock = first?.type === 'clock' && !first.exact;
    const figure = isClock ? undefined : plainFigure(mention);
    const spoken = figure?.clock;
    const around = parts.place === 'after' ? x.after(mention.to) : x.before(mention.from);
    const clocked = parts.place === 'after' || isClock || parts.clock === undefined
      || parts.clock.test(x.after(mention.to, 8)) || parts.clock.test(x.before(mention.from, 10));
    const minutes = isClock ? first.values[0] : (spoken ?? (figure?.values[0] ?? Infinity) * 60);
    // 'Four in the morning' needs a word such as 'at', since it may also count something.
    if (figure && !figure.digits && spoken === undefined && !figure.units.includes('hour') && !HOUR_LEAD.test(x.before(mention.from))) continue;
    if (!clocked || minutes === undefined || !Number.isInteger(minutes) || minutes < 60 || minutes >= HALF_DAY) continue;
    const hour = minutes / 60;
    const late = parts.night?.test(around) === true && hour >= 6;
    const early = parts.morning?.test(around) === true || (parts.night?.test(around) === true && hour < 5);
    const afternoon = late || (parts.afternoon?.test(around) === true && hour < 11);
    if (!early && !afternoon) continue;
    const value = minutes + (afternoon ? HALF_DAY : 0);
    const split = figure && spoken === undefined ? [...figure.values] : [...(first?.split ?? [])];
    mention.atoms = [atom('clock', [value], { exact: true, split, digits: first?.digits ?? true, firm: true })];
    Object.assign(mention, { kind: 'time', value: clockText(value), firm: true });
  }
}
