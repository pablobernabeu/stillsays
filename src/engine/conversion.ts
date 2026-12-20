/**
 * Spots figures that differ because a unit was converted, such as 10 miles
 * and 16 kilometres. Units are read on the English side only.
 */
import type { SideName } from './matching.ts';

export interface Measured {
  text: string;
  /** Where the fact stands in the text. */
  start: number;
  end: number;
  values: number[];
}

/** A translator may round '385 miles' to 620 kilometres, or an inch to 2 or 3 cm. */
const ROUNDING = 0.1;
const ROUNDING_OF_SMALL = 0.6;

const FACTORS: [unit: string, factors: number[]][] = [
  ['square miles?', [2.59]],
  ['miles?|mph', [1.609]],
  ['pounds?|lbs?', [0.4536]],
  // '1 in 5 people' holds no inches.
  ['inch(?:es)?|in(?!\\s+[a-z\\d])|"', [2.54, 25.4]],
  ['foot|feet|ft', [0.3048, 30.48]],
  ['yards?', [0.9144]],
  ['acres?', [0.4047, 4047]],
  ['stones?', [6.35]],
  ['ounces?|oz', [28.35]],
  ['pints?', [0.568, 568]],
  ['gallons?', [4.546, 3.785]],
];

/** The unit may follow the second figure of a range: '2 to 4 inches'. */
const AFTER_FIGURE = '^[\\s-]{0,2}(?:(?:to|and|or|by|[-–—])\\s*[\\d.,½¼¾]+[\\s-]{0,2})?(?:(?:of|an?|square|cubic|nautical)\\s)?';

const UNITS: [RegExp, number[]][] = FACTORS.map(([unit, factors]) => [new RegExp(`${AFTER_FIGURE}(?:${unit})(?![a-z])`, 'i'), factors]);

/** '80s' is how weather reports give a range of degrees Fahrenheit. */
const DEGREES = new RegExp(`${AFTER_FIGURE}(?:°\\s?F?(?![a-z])|degrees?|fahrenheit)|^s(?![a-z])`, 'i');

/** Metres for '6-foot-6' or '5 ft 10', whichever of the two figures was read. */
function heightIn(text: string, start: number, end: number): number | undefined {
  const feet = '(\\d)[\\s-]?(?:foot|feet|ft)[\\s-]?';
  const after = new RegExp(`^${feet}(\\d{1,2})(?!\\d)`, 'i').exec(text.slice(start, end + 10));
  const before = new RegExp(`${feet}(\\d{1,2})$`, 'i').exec(text.slice(Math.max(0, start - 8), end));
  const match = after ?? before;
  return match ? Number(match[1]) * 0.3048 + Number(match[2]) * 0.0254 : undefined;
}

export function conversionBetween(original: Measured, other: Measured, english: SideName): boolean {
  const [source, target] = english === 'original' ? [original, other] : [other, original];
  const written = source.text.slice(source.start, source.end);
  // '550 pound' was read as money, so the unit may be part of the fact.
  const figure = /^\D*[\d.,½¼¾]*\d/.exec(written);
  const figureEnd = figure ? source.start + figure[0].length : source.end;
  const rest = source.text.slice(figureEnd, figureEnd + 40);
  const pairsWith = (test: (from: number, to: number) => boolean): boolean =>
    source.values.some((from) => target.values.some((to) => from !== 0 && to !== 0 && test(from, to)));
  const close = (value: number, goal: number): boolean =>
    Math.abs(value - goal) <= Math.max(ROUNDING * goal, goal < 10 ? ROUNDING_OF_SMALL : 0);
  const height = heightIn(source.text, source.start, figureEnd);
  if (height !== undefined && target.values.some((to) => [to, to / 100].some((metres) => Math.abs(metres - height) < 0.06))) return true;
  if (UNITS.some(([unit, factors]) => unit.test(rest) && factors.some((factor) => pairsWith((from, to) => close(to, from * factor))))) return true;
  const weather = /\b\d0s$/.test(written);
  if (!weather && !DEGREES.test(rest)) return false;
  // A difference of 10 degrees Fahrenheit is one of 5.6 degrees Celsius.
  // Ovens are set in steps, so that 350 °F is given as 180 °C.
  const step = (to: number): number => (to > 100 ? 5.5 : 1);
  return pairsWith((from, to) => Math.abs((from - 32) / 1.8 - to) < step(to) || Math.abs(from / 1.8 - to) < 1);
}
