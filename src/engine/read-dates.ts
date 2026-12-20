/** Reads dates in figures, dates with the name of a month, and days of the week. */
import type { Fact } from './types.ts';
import { atom } from './extractor.ts';
import type { Extractor } from './extractor.ts';
import { wordPattern } from './text.ts';

const ISO_DATE = /(?<![\d.,/-])(\d{4})-(\d{2})-(\d{2})(?![\d-])/g;
const NUMERIC_DATE = /(?<![\d.,/:-])(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?!\d|[./:-]\d)/g;

const pad = (value: number): string => String(value).padStart(2, '0');

const isMonth = (value: number): boolean => value >= 1 && value <= 12;
const isDay = (value: number): boolean => value >= 1 && value <= 31;

function dateValue(year: number | undefined, month: number, day: number | undefined): string {
  if (year === undefined) return day === undefined ? `--${pad(month)}` : `--${pad(month)}-${pad(day)}`;
  return day === undefined ? `${year}-${pad(month)}` : `${year}-${pad(month)}-${pad(day)}`;
}

/** True when some date of a text can only be read with the month first, as in '04/23/2026'. */
export function putsMonthFirst(texts: string[]): boolean {
  let [monthFirst, dayFirst] = [false, false];
  for (const text of texts) {
    for (const match of text.matchAll(NUMERIC_DATE)) {
      const [first, second] = [Number(match[1]), Number(match[3])];
      if (isMonth(first) && isDay(second) && second > 12) monthFirst = true;
      if (isDay(first) && first > 12 && isMonth(second)) dayFirst = true;
    }
  }
  return monthFirst && !dayFirst;
}

export function readNumericDates(x: Extractor): void {
  for (const match of x.text.matchAll(ISO_DATE)) {
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (!isMonth(month) || !isDay(day) || !x.free(match.index, match.index + match[0].length)) continue;
    x.add('date', match.index, match.index + match[0].length, dateValue(year, month, day), [
      atom('figure', [day]), atom('month', [month]), atom('figure', [year]),
    ]);
  }
  for (const match of x.text.matchAll(NUMERIC_DATE)) {
    const [first, second] = [Number(match[1]), Number(match[3])];
    const yearText = match[4] ?? '';
    const end = match.index + match[0].length;
    const orders = [[first, second], [second, first]].filter(([day = 0, month = 0]) => isDay(day) && isMonth(month));
    if (!x.free(match.index, end) || orders.length === 0) continue;
    // The day comes first everywhere except in American writing.
    const [day = 0, month = 0] = (x.monthFirst ? orders.at(-1) : orders[0]) ?? [];
    const year = yearText.length === 4 ? Number(yearText) : 2000 + Number(yearText);
    const years = yearText.length === 4 ? [year] : [year, Number(yearText), year - 100];
    x.add('date', match.index, end, dateValue(year, month, day), [
      atom('figure', [day]), atom('month', [month]), atom('figure', years),
    ]);
  }
}

// Months ---------------------------------------------------------------------

interface MonthContext {
  day?: { value: number; start: number };
  dayAfter?: { value: number; end: number };
  year?: { value: number; end: number };
}

/** A number word just before a month: 'dix-sept juin', 'الثامن من تموز'. */
function dayInWords(x: Extractor, start: number, link: string): { value: number; start: number } | undefined {
  const finder = x.lexicon?.numbers;
  if (!finder) return undefined;
  const before = x.before(start);
  const gap = new RegExp(`[\\s,]+${link}$`, 'iu').exec(before);
  if (!gap) return undefined;
  const hit = finder.find(before).at(-1);
  if (!hit || hit.end !== gap.index || !x.free(start - before.length + hit.start, start)) return undefined;
  const { values: [value = 0] = [], known = false } = finder.meaning(hit.word) ?? {};
  // English and Arabic count days with ordinals: 'the seventeenth of June'.
  // 'One' and 'two' often belong to something else.
  const isDayWord = known || x.lang === 'en' || hit.prefix.endsWith('ال');
  return isDayWord && Number.isInteger(value) && value >= 3 && value <= 31 ? { value, start: start - before.length + hit.start } : undefined;
}

function aroundMonth(x: Extractor, start: number, end: number): MonthContext {
  const joiner = x.lexicon?.lexicon.dateJoiner;
  const link = joiner === undefined ? '' : `(?:(?:${wordPattern(joiner, x.lang)})\\s+)?`;
  const context: MonthContext = {};
  const before = x.before(start);
  const day = new RegExp(`(?<![\\d.,:/])(\\d{1,2})(?:\\.|[º°ª]|-?[\\p{L}\\p{M}]{1,3})?[\\s,]*${link}$`, 'iu').exec(before);
  if (day && isDay(Number(day[1]))) {
    const at = start - before.length + day.index;
    if (x.free(at, start)) context.day = { value: Number(day[1]), start: at };
  }
  let rest = end;
  if (!context.day) {
    const dayAfter = /^\.?\s?(\d{1,2})(?:st|nd|rd|th)?(?![\p{L}\d%]|[.:,]\d{1,3}(?!\d)|\s?(?:%|am\b|pm\b|a\.m|p\.m))/iu.exec(x.after(end));
    if (dayAfter && isDay(Number(dayAfter[1]))) {
      rest = end + dayAfter[0].length;
      if (x.free(end, rest)) context.dayAfter = { value: Number(dayAfter[1]), end: rest };
      else rest = end;
    }
  }
  if (!context.day && !context.dayAfter) {
    const words = dayInWords(x, start, link);
    if (words) context.day = words;
  }
  const year = new RegExp(`^[.']?[\\s,]*${link}([12]\\d{3})(?!\\d|[.,]\\d|\\s?%)`, 'iu').exec(x.after(rest));
  if (year && x.free(rest, rest + year[0].length)) context.year = { value: Number(year[1]), end: rest + year[0].length };
  return context;
}

const MONTH_LEAD = /\b(?:in|since|until|till|during|last|next|this|every|each|early|late|mid|end of|start of|beginning of|month of)[\s-]+$/i;
const MONTH_LEAD_WEAK = /\b(?:by|from|to|of|on|before|after|between|and|or|through)\s+$/i;

/**
 * English 'May', 'March' and 'August' are also a surname, a modal verb, a
 * noun and an adjective. A day, a year or a word such as 'since' settles it.
 */
function englishMonthIsSure(x: Extractor, word: string, start: number, context: MonthContext, month: number): boolean {
  const capital = /^\p{Lu}/u.test(x.text.slice(start, start + 1));
  if (!capital) {
    const ordinal = context.day && /\d(?:st|nd|rd|th)/i.test(x.text.slice(context.day.start, start));
    if (month === 5) return context.year !== undefined || ordinal === true;
    return context.day !== undefined || context.dayAfter !== undefined || context.year !== undefined;
  }
  if (context.day || context.dayAfter || context.year) return true;
  const before = x.before(start);
  return MONTH_LEAD.test(before) || (word !== 'may' && MONTH_LEAD_WEAK.test(before));
}

export function readMonths(x: Extractor): void {
  const finder = x.lexicon?.months;
  if (!finder) return;
  const ambiguous = x.lexicon?.lexicon.ambiguousMonths ?? [];
  const hits = finder.find(x.text);
  hits.forEach((hit, index) => {
    const meaning = finder.meaning(hit.word);
    if (!meaning || !x.free(hit.start, hit.end)) return;
    const { month, short } = meaning;
    // Arabic often gives both calendars' names: 'تشرين الأول/أكتوبر'.
    const next = hits[index + 1];
    const repeated =
      next !== undefined &&
      finder.meaning(next.word)?.month === month &&
      /^\s?[/(-]\s?$/.test(x.text.slice(hit.end, next.start - next.prefix.length));
    const nameEnd = repeated ? next.end : hit.end;
    const context = aroundMonth(x, hit.start, nameEnd);
    const dated = context.day !== undefined || context.dayAfter !== undefined || context.year !== undefined;
    let sure = dated || !(short || ambiguous.includes(month));
    if (x.lang === 'en' && ambiguous.includes(month) && !short) sure = englishMonthIsSure(x, hit.word, hit.start, context, month);
    // April and June are also first names.
    if (x.lang === 'en' && !dated && (month === 4 || month === 6) && /^\s\p{Lu}\p{Ll}/u.test(x.after(hit.end))) sure = MONTH_LEAD.test(x.before(hit.start));
    if (!sure) {
      // 'You may apply' says nothing about May, and would hide a wrong month beside it.
      if (x.lang === 'en' && month === 5 && x.text[hit.start] === 'm') return;
      x.note('date', hit.start, hit.end, dateValue(undefined, month, undefined), [atom('month', [month], { firm: false, known: false })]);
      return;
    }
    const start = context.day?.start ?? hit.start;
    const end = context.year?.end ?? context.dayAfter?.end ?? nameEnd;
    const day = context.day?.value ?? context.dayAfter?.value;
    const atoms = [atom('month', [month])];
    if (day !== undefined) atoms.push(atom('figure', [day]));
    if (context.year) atoms.push(atom('figure', [context.year.value]));
    x.add('date', start, end, dateValue(context.year?.value, month, day), atoms);
  });
}

// Days of the week -------------------------------------------------------------

export interface Weekday {
  /** 1 for Monday to 7 for Sunday. */
  day: number;
  fact: Fact;
}

/** How near a date, a time or another day has to stand to show that a loose word means a day. */
const BESIDE = 14;

/**
 * Days of the week. Short forms and words with a second meaning, such as
 * 'sat' and Romanian 'luni', count only beside a date, a time or a sure day.
 */
export function readWeekdays(x: Extractor): Weekday[] {
  const finder = x.lexicon?.weekdays;
  if (!finder) return [];
  const hits = finder.find(x.text).flatMap((hit) => {
    const meaning = finder.meaning(hit.word);
    return meaning && x.free(hit.start, hit.end) ? [{ ...hit, ...meaning }] : [];
  });
  const moments = [
    ...x.mentions.filter(({ kind, firm }) => (kind === 'date' || kind === 'time') && firm).map(({ from, to }) => ({ from, to })),
    ...hits.filter(({ sure }) => sure).map(({ start, end }) => ({ from: start, to: end })),
  ];
  const isBeside = (start: number, end: number): boolean =>
    moments.some(({ from, to }) => (from >= end && from - end <= BESIDE) || (to <= start && start - to <= BESIDE));
  return hits
    .filter(({ sure, start, end }) => sure || isBeside(start, end))
    .map(({ day, start, end }) => ({ day, fact: x.fact('date', start, end, String(day)) }));
}
