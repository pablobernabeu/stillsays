/**
 * Units of measure and currencies. A unit is read directly after a figure, or
 * directly before it in the case of a currency sign.
 */

/** 'dollar' and 'peso' stand for several currencies, since a sign seldom says which. */
export type Unit =
  | 'second' | 'minute' | 'hour' | 'day' | 'working-day' | 'week' | 'month' | 'year'
  | 'mcg' | 'mg' | 'g' | 'kg' | 'ounce' | 'lb' | 'stone'
  | 'ml' | 'cl' | 'l'
  | 'mm' | 'cm' | 'm' | 'km' | 'inch' | 'foot' | 'yard' | 'mile'
  | 'celsius' | 'fahrenheit' | 'percent'
  | 'sterling' | 'penny' | 'euro' | 'cent' | 'dollar' | 'peso' | 'rupee' | 'taka' | 'zloty' | 'leu' | 'hryvnia' | 'turkish-lira' | 'real' | 'yen';

/**
 * Signs and abbreviations that writers of every script use. Capitals count,
 * because 'M' is a million and 'G' is a mobile network.
 */
const SYMBOLS: [written: string, units: Unit[]][] = [
  ['mcg', ['mcg']], ['µg', ['mcg']], ['μg', ['mcg']], ['mg', ['mg']], ['g', ['g']], ['kg', ['kg']], ['Kg', ['kg']], ['KG', ['kg']],
  ['lb', ['lb']], ['lbs', ['lb']], ['oz', ['ounce']],
  ['ml', ['ml']], ['mL', ['ml']], ['cl', ['cl']], ['l', ['l']], ['L', ['l']],
  ['mm', ['mm']], ['cm', ['cm']], ['km', ['km']], ['Km', ['km']], ['ft', ['foot']],
  ['min', ['minute']], ['mins', ['minute']], ['h', ['hour']], ['hrs', ['hour']],
  ['°C', ['celsius']], ['ºC', ['celsius']], ['° C', ['celsius']], ['º C', ['celsius']], ['℃', ['celsius']],
  ['°F', ['fahrenheit']], ['ºF', ['fahrenheit']], ['° F', ['fahrenheit']], ['º F', ['fahrenheit']], ['℉', ['fahrenheit']],
  ['°', ['celsius', 'fahrenheit']],
];

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const symbolUnits = new Map(SYMBOLS);
const SYMBOL = new RegExp(
  `[\\s-]{0,2}(${SYMBOLS.map(([written]) => escaped(written)).sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{M}\\p{N}])`,
  'uy',
);

/** The unit sign that stands at a position, with the position after it. */
export function symbolAt(text: string, at: number): { units: Unit[]; end: number } | undefined {
  SYMBOL.lastIndex = at;
  const match = SYMBOL.exec(text);
  const units = match ? symbolUnits.get(match[1] ?? '') : undefined;
  return match && units ? { units, end: at + match[0].length } : undefined;
}

const CURRENCIES: [RegExp, Unit[]][] = [
  [/£|GBP/i, ['sterling']], [/€|EUR/i, ['euro']], [/R\$/, ['real']], [/US\$|USD/i, ['dollar']], [/\$/, ['dollar', 'peso']],
  [/₹|₨|INR|PKR|^\s*Rs\.?\s*$/i, ['rupee']], [/¥/, ['yen']], [/₺/, ['turkish-lira']], [/₴/, ['hryvnia']], [/zł/i, ['zloty']],
];

/** The currency that a sign or code such as '£' or 'EUR' stands for. */
export function currencyOf(sign: string): Unit[] {
  return CURRENCIES.find(([pattern]) => pattern.test(sign))?.[1] ?? [];
}

const KINDS: Unit[][] = [
  ['celsius', 'fahrenheit'],
  ['second', 'minute', 'hour', 'day', 'working-day', 'week', 'month', 'year'],
  ['mcg', 'mg', 'g', 'kg', 'ounce', 'lb', 'stone', 'ml', 'cl', 'l'],
  ['mm', 'cm', 'm', 'km', 'inch', 'foot', 'yard', 'mile'],
];

/** What is measured: 0 for temperature, 1 for time, 2 for an amount, 3 for length, and -1 for money and the rest. */
const kindOf = (unit: Unit): number => KINDS.findIndex((kind) => kind.includes(unit));

export const isTemperature = (units: Unit[]): boolean => units.some((unit) => kindOf(unit) === 0);
export const isTime = (units: Unit[]): boolean => units.some((unit) => kindOf(unit) === 1);
export const isDose = (units: Unit[]): boolean => units.some((unit) => kindOf(unit) === 2);

/** Both measure the same thing, as days and weeks do. */
export const sameKind = (a: Unit[], b: Unit[]): boolean => a.some((unit) => b.some((other) => kindOf(unit) === kindOf(other)));

/** Whether two sets of units can mean the same. A figure without a known unit fits any other. */
export function unitsFit(a: Unit[], b: Unit[], exact: boolean): boolean {
  if (a.length === 0 || b.length === 0 || a.some((unit) => b.includes(unit))) return true;
  // Another language may have its own phrase for a working day.
  return !exact && [a, b].some((units) => units.includes('working-day')) && [a, b].some((units) => units.includes('day'));
}

const MINUTES: Partial<Record<Unit, number>> = { second: 1 / 60, minute: 1, hour: 60, day: 1440, week: 10_080 };
const MONTHS: Partial<Record<Unit, number>> = { month: 1, year: 12 };

/** The days that a month may be put into. Four weeks make one month, but 48 weeks make no year. */
const FEWEST_DAYS = (months: number): number => months * (months <= 3 ? 28 : 30);
const MOST_DAYS = (months: number): number => months * 31.1;

/** A length of time with the shorter one that follows it: '1 hour 30 minutes' is 90 minutes. */
export function addDuration(value: number, unit: Unit, more: number, smaller: Unit): number | undefined {
  for (const sizes of [MINUTES, MONTHS]) {
    const [a, b] = [sizes[unit], sizes[smaller]];
    if (a !== undefined && b !== undefined && a > b) return (value * a) / b + more;
  }
  return undefined;
}

/** True when the two are the same length of time, such as 28 days and 4 weeks, or may be meant as such. */
export function sameDuration(value: number, unit: Unit, other: number, otherUnit: Unit): boolean {
  const close = (a: number, b: number): boolean => Math.abs(a - b) < 0.01 * Math.max(a, b, 0.1);
  const [a, b] = [MINUTES[unit], MINUTES[otherUnit]];
  const [c, d] = [MONTHS[unit], MONTHS[otherUnit]];
  if (a !== undefined && b !== undefined) return close(value * a, other * b);
  if (c !== undefined && d !== undefined) return close(value * c, other * d);
  const [months, days] = a !== undefined && d !== undefined ? [other * d, (value * a) / 1440]
    : b !== undefined && c !== undefined ? [value * c, (other * b) / 1440] : [0, 0];
  return months > 0 && days >= FEWEST_DAYS(months) && days <= MOST_DAYS(months);
}
