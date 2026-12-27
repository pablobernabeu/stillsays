/**
 * Every sentence that the page writes. The fixed prose of a page is in its
 * HTML file, and everything that depends on the documents is here.
 *
 * The wording follows 'The promise, and its limits' in docs/DESIGN.md: the
 * page says where to look, and never that a version is right.
 */

import type { CheckId, CheckRun, Display, Finding, LangCode, Mode, ReaderNote, Warning } from '../engine/types.ts';
import type { FoundFormat, ReadErrorCode } from '../readers/errors.ts';
import type { TranslateErrorCode } from '../translate/errors.ts';
import type { Trouble } from './background-protocol.ts';
import { plainShare, SMALL_TEST, wholeInterval, type Interval, type Judge, type Use, type Verdicts } from './evidence-data.ts';
import { OTHER_LANGUAGE, type LanguageProblem, type LanguageSupport, type SupportLevel } from './languages.ts';
import type { KeepOutcome } from './offline-copy.ts';
import type { Tally, Verdict } from './places.ts';

export type Side = 'original' | 'other';

// Small tools -----------------------------------------------------------------

export function count(number: number, one: string, many: string): string {
  return `${number.toLocaleString('en-GB')} ${number === 1 ? one : many}`;
}

export function list(items: string[], last = 'and'): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1)}`;
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const numberWord = (number: number): string => WORDS[number] ?? String(number);

const RIGHT_TO_LEFT = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Thaana}\p{Script=Syriac}]/u;

/**
 * A value in quotation marks. Right-to-left words are wrapped in invisible
 * marks that keep them from moving the English words around them.
 */
export function quoted(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim();
  return RIGHT_TO_LEFT.test(text) ? `‘⁨${text}⁩’` : `‘${text}’`;
}

/** A space that keeps a figure and what it counts on one line. */
const TIE = '\u00a0';

export const megabytes = (bytes: number): string => `${Math.round(bytes / 1e6)}${TIE}MB`;

function longDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

// Languages -------------------------------------------------------------------

/** Names that differ from the browser's own list, or that some browsers do not have. */
const NAMES: Readonly<Record<LangCode, string>> = { bn: 'Bengali', ckb: 'Kurdish (Sorani)', [OTHER_LANGUAGE]: 'Another language' };
const NATIVE_NAMES: Readonly<Record<LangCode, string>> = {
  ckb: 'کوردی',
  ps: 'پښتو',
  so: 'Soomaali',
  sq: 'shqip',
  ti: 'ትግርኛ',
};

function browserName(lang: LangCode, inLanguage: string): string | undefined {
  try {
    return new Intl.DisplayNames([inLanguage], { type: 'language', fallback: 'none' }).of(lang);
  } catch {
    return undefined;
  }
}

export function languageName(lang: LangCode): string {
  return NAMES[lang] ?? browserName(lang, 'en-GB') ?? lang;
}

/** 'Spanish (español)', for a list in which people look for either name. */
export function languageOption(lang: LangCode): string {
  const name = languageName(lang);
  if (lang === OTHER_LANGUAGE) return name;
  const own = NATIVE_NAMES[lang] ?? browserName(lang, lang);
  return own && own.toLowerCase() !== name.toLowerCase() ? `${name} (${own})` : name;
}

export const chooseLanguage = (): string => 'Choose the language';

/** Heading of a group in the list of languages, so that the list says what each one offers. */
export function supportGroup(level: SupportLevel): string {
  const groups: Record<SupportLevel, string> = {
    words: 'Numbers, dates, links and negatives',
    translation: 'Numbers and links at once, negatives after translation into English',
    figures: 'Numbers and links only',
    untested: 'Not tested yet',
  };
  return groups[level];
}

const CHECKS_OFFERED: Record<CheckId, string> = {
  number: 'numbers',
  date: 'dates',
  time: 'times',
  link: 'links',
  negation: 'negatives',
  obligation: 'obligation words',
  passage: 'missing passages',
};

export function languageSupport({ lang, now, afterTranslation, tested }: LanguageSupport): string {
  const name = lang === OTHER_LANGUAGE ? 'a language that is not listed' : languageName(lang);
  const gained = afterTranslation.filter((check) => !now.includes(check)).map((check) => CHECKS_OFFERED[check]);
  return [
    `Checks for ${name}: ${list(now.map((check) => CHECKS_OFFERED[check]))}.`,
    ...(gained.length === 0 ? [] : [`After translation into English, also ${list(gained)}.`]),
    ...(tested === false ? [untested(lang)] : []),
  ].join(' ');
}

/** Beside the results, where the figures for other languages stand. */
export const neverTested = (lang: LangCode): string =>
  `${untested(lang)} Nobody knows how many errors they miss there.`;

/** For a language without published figures. */
export const untested = (lang: LangCode): string =>
  `The checks have not been tested in ${lang === OTHER_LANGUAGE ? 'this language' : languageName(lang)}, so everything that they find is shown as a hint.`;

// Names of the two sides --------------------------------------------------------

export interface SideNames {
  mode: Mode;
  /** Heading above a passage: 'Spanish translation'. */
  heading: Record<Side, string>;
  /** Inside a sentence: 'the Spanish'. */
  the: Record<Side, string>;
}

export function sideNames(mode: Mode, langs: Record<Side, LangCode>): SideNames {
  if (mode === 'rewrite') {
    return {
      mode,
      heading: { original: 'Original', other: 'Rewrite' },
      the: { original: 'the original', other: 'the rewrite' },
    };
  }
  const heading = (lang: LangCode, role: string): string =>
    lang === OTHER_LANGUAGE ? capital(role) : `${languageName(lang)} ${role}`;
  const telling = langs.original !== langs.other && Object.values(langs).every((lang) => lang !== OTHER_LANGUAGE);
  const short = (lang: LangCode): string => `the ${languageName(lang).replace(/ \(.*\)$/, '')}`;
  return {
    mode,
    heading: { original: heading(langs.original, 'original'), other: heading(langs.other, 'translation') },
    the: telling
      ? { original: short(langs.original), other: short(langs.other) }
      : { original: 'the original', other: 'the translation' },
  };
}

// The tool ---------------------------------------------------------------------

export const tabName = (mode: Mode): string => (mode === 'translation' ? 'Translation' : 'Rewrite');
export const modesLabel = (): string => 'Kind of comparison';

export function tabHint(mode: Mode): string {
  return mode === 'translation'
    ? 'One version in English and one in another language, in either direction.'
    : 'Two versions in English: the original, and one that was simplified, shortened or polished.';
}

/** 'the original', 'the translation' or 'the rewrite', when the languages do not matter. */
const role = (mode: Mode, side: Side): string =>
  side === 'original' ? 'the original' : mode === 'translation' ? 'the translation' : 'the rewrite';

export const paneName = (mode: Mode, side: Side): string => capital(role(mode, side).slice(4));
export const paneText = (mode: Mode, side: Side): string => `Text of ${role(mode, side)}`;
export const panePlaceholder = (mode: Mode, side: Side): string =>
  `Paste ${role(mode, side)} here, or drop a Word or text file.`;
export const paneLanguage = (mode: Mode, side: Side): string => `Language of ${role(mode, side)}`;
export const otherLanguage = (side: Side, guess: LangCode, chosen: LangCode): string =>
  `${capital(role('translation', side))} looks like ${languageName(guess)}, but ${languageName(chosen)} is chosen.`;
export const changeLanguage = (lang: LangCode): string =>
  lang === OTHER_LANGUAGE ? `Choose ‘${languageName(lang)}’` : `Change to ${languageName(lang)}`;
export const chooseFile = (): string => 'Choose a file';
export const chooseFileFor = (mode: Mode, side: Side): string => `Choose a file for ${role(mode, side)}`;
export const dropHere = (): string => 'Drop the file here';
export const droppedBeside = (): string => 'The file landed beside the two texts, so it was not read. Drop it on one of the two sides.';
export const removeFile = (): string => 'Remove the file';
export const editAsText = (): string => 'Edit as text';
export const readingFile = (name: string): string => `Reading ${name}…`;
export const fileSize = (paragraphs: number): string => count(paragraphs, 'paragraph', 'paragraphs');
export const fileRead = (name: string, paragraphs: number): string => `${name} was read: ${fileSize(paragraphs)}.`;
export const filePreview = (name: string): string => `Text of ${name}`;
export const previewCut = (shown: number, all: number): string =>
  `Only the first ${shown.toLocaleString('en-GB')} of ${count(all, 'paragraph is', 'paragraphs are')} shown here. All of them are compared.`;
export const compareButton = (): string => 'Compare the two versions';
export const comparing = (): string => 'Comparing…';
export const clearButton = (): string => 'Clear both';
export const cleared = (): string => 'Both texts were cleared.';
export const textsReplaced = (): string => 'The texts that you had entered are no longer here.';
export const putBack = (): string => 'Put them back';
export const tryExample = (): string => 'Try an example:';

export function fileNote(note: ReaderNote): string {
  const notes: Record<ReaderNote, string> = {
    'tracked-changes-accepted': 'The file has tracked changes. They were read as if all had been accepted.',
    'comments-ignored': 'Comments in the margin were left out.',
    'images-ignored': 'Pictures were left out, with any words inside them.',
    'text-boxes-included': 'The words in text boxes were included.',
    'headers-footers-ignored': 'The header and footer were left out. Compare any number or date in them by eye.',
  };
  return notes[note];
}

export function readError(code: ReadErrorCode, found?: FoundFormat): string {
  const refused: Record<FoundFormat, string> = {
    'old-word': 'This is an older Word file (.doc). Open it in Word, save it as .docx and try again.',
    pdf: 'This is a PDF file, which this page cannot read. Use the Word file that it was made from, or copy the text and paste it here.',
    rtf: 'This is a rich text file (.rtf). Open it in Word, save it as .docx and try again.',
    'open-document': 'This is an OpenDocument file. Save it as .docx and try again.',
    spreadsheet: 'This is a spreadsheet. Copy the cells and paste them here.',
    presentation: 'This is a presentation. Copy the text and paste it here.',
    image: 'This is a picture. The page can only read text.',
    other: 'The page cannot read this kind of file. It reads Word files (.docx) and plain text files (.txt or .md).',
  };
  const errors: Record<ReadErrorCode, string> = {
    'not-a-docx': refused[found ?? 'other'],
    encrypted: 'This file is protected by a password. Save a copy without the password and try again.',
    'too-large': 'This file is too large. The limit is 20 MB. Save a copy without the pictures, or copy the text and paste it here.',
    damaged: 'This file could not be read to the end. Open it in Word, save it again and try the new copy.',
    empty: 'No text was found in this file. If it is a scan, the page cannot read it.',
  };
  return errors[code];
}

const fileLocked = (): string =>
  'The file could not be opened. If it is open in another program, close it there and try again.';
export const tooMuchText = (): string =>
  'This is more text than the page can take. The limit is 2 million characters or 50,000 paragraphs. Copy the part that you need and paste it here.';
const fileFault = (): string =>
  'The file could not be read because of a fault in this page. You can copy its text and paste it here. If it happens with other files too, please report it.';
export function fileTrouble(trouble: Trouble): string {
  if (trouble.kind === 'unreadable') return readError(trouble.code, trouble.found);
  if (trouble.kind === 'locked') return fileLocked();
  return trouble.kind === 'too-much-text' ? tooMuchText() : fileFault();
}
export const nothingToRead = (): string => 'There are no words or figures here that could be compared.';
export const oneFileOnly = (): string => 'Only the first file was read. Add the other version on the other side.';
export const emptyPane = (mode: Mode, side: Side): string => `Add ${role(mode, side)} first.`;

export function languageProblem(problem: LanguageProblem, mode: Mode): string {
  if (problem.kind === 'unknown') {
    return `Choose the language of ${role(mode, problem.side)}. The page cannot tell it from this text.`;
  }
  if (problem.kind === 'both-english') return 'English is set for both versions. If that is right, they belong under Rewrite. If not, change the language of one of them.';
  return `${capital(role(mode, problem.side))} looks like ${languageName(problem.lang)}. The checks for rewrites read English only.`;
}

export const moveTo = (mode: Mode): string => `Move both texts to ${tabName(mode)}`;
export const compareAnyway = (): string => 'It is English, compare it';
export const neitherEnglish = (): string =>
  'Neither version is in English. Numbers, dates and links can still be compared, but the checks were tested only with English on one side.';
export const tooLong = (sentences: number, limit: number): string =>
  `One of the texts has ${sentences.toLocaleString('en-GB')} sentences, which is too long to compare in one go. The limit is ${limit.toLocaleString('en-GB')} on each side, about 150 pages. Compare them in parts, such as one chapter at a time.`;
export const comparisonFailed = (): string =>
  'The comparison stopped because of a fault in this page. Reload the page and try again. If it happens twice, please report it.';

// Results ----------------------------------------------------------------------

const version = (mode: Mode): string => (mode === 'translation' ? 'translation' : 'rewrite');

const placesToLook = (places: number): string => count(places, 'place to look at', 'places to look at');

export const nothingFound = (mode: Mode): string =>
  `Nothing found by these checks. This does not mean that the ${version(mode)} is right.`;
/** In place of `nothingFound` where the release rule kept something out, because the checks did find it. */
export const nothingCertain = (mode: Mode): string =>
  `These checks found nothing certain enough to show. This does not mean that the ${version(mode)} is right.`;

/** Without a count or a list, which would bring back the hints that the release rule keeps out. */
export const leftOutHere = (mode: Mode): string =>
  `Some findings are not shown, because in tests findings of their kind were false too often in ${mode === 'translation' ? 'this language' : 'rewrites'}.`;

/**
 * How much the checks leave unseen, said wherever a short list could reassure. The share comes from
 * the major accuracy errors of WMT24 MQM and Bio-MQM that involve a figure, a date, a negation or an
 * omission: 9 of 40 and 80 of 318 (docs/EVIDENCE.md). Those texts are translations, so a rewrite is
 * told only what the checks look at.
 */
export function howMuchMissed(mode: Mode): string {
  if (mode === 'rewrite') {
    return 'The checks look only at figures, dates, links, negatives, words such as ‘must’ and missing passages, so a wrong word, a changed name or a lost condition goes unseen.';
  }
  return 'The checks look only at figures, dates, links, negatives and missing passages, so a wrong word or name goes unseen. Professional annotators had marked the errors in a set of test translations, most of them made by machine. Of the serious errors there that involved a figure, a date, a negative or something left out, the checks pointed to only about 1 in 4.';
}

export function summary({ main, hints, leftOut }: Tally, mode: Mode): string {
  if (main > 0) return placesToLook(main);
  if (hints > 0) return count(hints, 'weaker hint to look at', 'weaker hints to look at');
  return leftOut ? nothingCertain(mode) : nothingFound(mode);
}

const lostNot = (): string => 'a possible lost or added ‘not’';

/** ', 2 of them about a possible lost or added ‘not’'. Says nothing when none is. */
function aboutNegatives(negatives: number, hints: number): string {
  if (negatives === 0) return '';
  if (negatives < hints) return `, ${negatives.toLocaleString('en-GB')} of them about ${lostNot()}`;
  return hints === 1 ? `, about ${lostNot()}` : `, all about ${lostNot()}`;
}

export function summaryDetail({ main, hints, negatives, leftOut }: Tally, mode: Mode): string {
  const without = leftOut ? `${leftOutHere(mode)} ` : '';
  if (main === 0 && hints === 0) return `${without}${howMuchMissed(mode)}`;
  if (main === 0) {
    const begin = negatives === 0 ? '' : ` Begin with the ${negatives === 1 ? 'hint' : count(negatives, 'hint', 'hints')} about ${lostNot()}.`;
    return `This does not mean that the ${version(mode)} is right.${begin} ${without}${howMuchMissed(mode)}`;
  }
  // The hints come first, so that 'them' still refers to the places counted in the heading.
  const more = hints === 0 ? '' : `${count(hints, 'weaker hint follows', 'weaker hints follow')} them${aboutNegatives(negatives, hints)}. `;
  return `${more}${without}A passage that is not listed may still be wrong. ${howMuchMissed(mode)}`;
}

export const outdated = (): string =>
  'A text or its language was changed after this comparison. Compare again to bring the list up to date.';

export const negativesHeading = (hints: number): string => `${count(hints, 'weaker hint', 'weaker hints')} about ${lostNot()}`;
export const negativesExplained = (): string =>
  'The checks are less sure of these. The other version may say the same without a word such as ‘not’, as ‘it is free’ does for ‘you do not have to pay’. Read each one all the same, because a lost ‘not’ turns a sentence into its opposite.';

/** `others` is true when the hints about negatives stand above in a group of their own. */
export const hintsHeading = (hints: number, others: boolean): string =>
  others ? count(hints, 'other weaker hint', 'other weaker hints') : count(hints, 'weaker hint', 'weaker hints');
export const hintsExplained = (): string =>
  'These often have a harmless reason, such as a figure written as a word or a sentence joined to the one before it. Amounts, dates and passages come first.';

/** Below the first passages of a long run. */
export const morePassagesAfter = (more: number): string => count(more, 'more passage follows', 'more passages follow');
export const morePassages = (more: number): string => `${morePassagesAfter(more)}. The view ‘${documentView()}’ has them all.`;

/** What the reader should know about the two texts before any single place. */
export function warningText(warning: Warning, names: SideNames, endsWith = ''): string {
  if (warning.kind === 'identical') {
    return 'There is nothing to compare. If you expected a difference, check that you chose the right files.';
  }
  if (warning.kind === 'unrelated') {
    return 'Too little in one of them corresponds to the other. Check that you chose the right files, because the places below mean little if you did not.';
  }
  const other = warning.side === 'original' ? 'other' : 'original';
  const [short, long] = [names.the[warning.side], names.the[other]];
  const after = endsWith === '' ? '' : `, after ${quoted(endsWith)}`;
  const passages = warning.missing === 1 ? 'passage' : count(warning.missing, 'passage', 'passages');
  return `${capital(short)} seems to stop early${after}. Nothing in it corresponds to the last ${passages} of ${long}. Check that the file is complete.`;
}

/** Takes the place of the count when the comparison itself is in doubt. */
export function warningHeading({ kind }: Warning): string | undefined {
  if (kind === 'identical') return 'The two versions are exactly the same';
  return kind === 'unrelated' ? 'These two texts may not belong together' : undefined;
}

const CHECK_LABELS: Record<CheckId, string> = {
  number: 'Number',
  date: 'Date',
  time: 'Time',
  link: 'Link or address',
  negation: 'Negative',
  obligation: 'Obligation',
  passage: 'Passage',
};

export const checkLabel = (check: CheckId): string => CHECK_LABELS[check];

/** From this length on, the end of a text that is missing is counted and shown in part only. */
export const MANY_PASSAGES = 6;

/** One plain sentence of what differs. */
export function findingSentence(finding: Finding, names: SideNames): string {
  const { original, other } = names.the;
  const { check, change, note, originalValue, otherValue } = finding;
  const [has, lacks] = change === 'added' ? [other, original] : [original, other];
  if (check === 'passage') {
    const passages = finding[change === 'added' ? 'other' : 'original'].length;
    const what = passages >= MANY_PASSAGES ? `${passages.toLocaleString('en-GB')} passages in a row` : 'a passage';
    return `${capital(has)} has ${what} with no clear counterpart in ${lacks}.`;
  }
  if (check === 'negation') return negationSentence(finding, names);
  if (originalValue !== undefined && otherValue !== undefined) {
    return `${capital(original)} says ${quoted(originalValue)} and ${other} says ${quoted(otherValue)}.${aboutBoth(finding)}`;
  }
  const value = quoted(originalValue ?? otherValue ?? '');
  const reason =
    note === 'likely-conversion' ? ' It may be there in other units.' : note === 'may-be-in-words' ? ' It may be there as a word.' : '';
  return `${capital(has)} says ${value}, and the checks did not find it in ${lacks}.${reason}`;
}

/** What the note adds when both versions have a value. */
function aboutBoth(finding: Finding): string {
  const { check, note } = finding;
  const same = check === 'date' ? 'date' : check === 'time' ? 'time' : 'figure';
  switch (note) {
    case 'likely-conversion':
      return ' It may be the same amount in other units.';
    case 'unit-differs':
      return onlySignDiffers(finding)
        ? ' Only one of the two has a minus sign or a word for it.'
        : ' The figure is the same, but its unit, currency or sign is not.';
    case 'limit-differs':
      return ` The ${same} is the same, but the limit may be turned round.`;
    case 'places-exchanged':
      return check === 'date'
        ? ' The day and the month, or two dates, may have changed places.'
        : ' Both versions have both values, and they may have changed places.';
    case 'weekday-differs':
      return ' These look like different days of the week.';
    default:
      if (!haveSameDigits(finding)) return '';
      if (check === 'time') return ' The figures are the same, but one may mean the morning and the other the evening.';
      return mayBeThousands(finding) ? ' A comma or a point can stand for thousands in one language and for decimals in the other.' : '';
  }
}

const haveSameDigits = ({ originalValue = '', otherValue = '' }: Finding): boolean =>
  originalValue.replace(/\D/g, '') === otherValue.replace(/\D/g, '');

/** '1,125 mg' on both sides, which is a thousand in English and little more than one in Spanish. */
const mayBeThousands = (finding: Finding): boolean =>
  finding.check === 'number' && haveSameDigits(finding) && /\d[.,]\d{3}/.test(finding.originalValue ?? '');

/** '-18°C' and '18 °C'. The values are quoted without their sign. */
const onlySignDiffers = ({ originalValue, otherValue }: Finding): boolean =>
  originalValue !== undefined && originalValue.replace(/\s/g, '') === otherValue?.replace(/\s/g, '');

function negationSentence({ change, note, originalValue, otherValue, basis }: Finding, names: SideNames): string {
  const { original, other } = names.the;
  if (note === 'count-differs') {
    return originalValue !== undefined && otherValue !== undefined
      ? `Both versions have negative words, but not the same number: ${quoted(originalValue)} in ${original} and ${quoted(otherValue)} in ${other}.`
      : 'Both versions have negative words, but not the same number of them.';
  }
  const [has, lacks] = change === 'added' ? [other, original] : [original, other];
  const value = change === 'added' ? otherValue : originalValue;
  // Only the English made from the passage shows the negative, so there is no word to quote.
  if (value === undefined) return `Translated back into English, ${has} has a negative word, and ${lacks} has none.`;
  const where = basis === 'back-translation' ? `${lacks}, also after translation into English` : lacks;
  return `${capital(has)} says ${quoted(value)}, and the checks found no negative word in ${where}.`;
}

/** Something to put to a speaker of the language, or to the author of the rewrite. */
export function findingQuestion(finding: Finding, names: SideNames): string {
  const { original, other } = names.the;
  const { check, change, note, originalValue, otherValue } = finding;
  const added = change === 'added';
  if (check === 'passage') {
    return added
      ? `This part seems to be only in ${other}. Was it meant to be added?`
      : `Is this part somewhere else in ${other}, or was it left out?`;
  }
  if (check === 'negation') {
    if (note === 'count-differs') return 'Do the two passages agree on what is so and what is not?';
    return added
      ? `${capital(other)} says that something is not so, or must not be done. Does ${original} mean that?`
      : `${capital(original)} says that something is not so, or must not be done. Does ${other} say that too?`;
  }
  if (check === 'obligation') {
    if (originalValue !== undefined && otherValue !== undefined) {
      return `Do ${quoted(originalValue)} and ${quoted(otherValue)} ask the same of the reader here?`;
    }
    return added
      ? `Does ${original} ask for this as firmly as ${other} does?`
      : `Is it still clear to the reader of ${other} whether this is required?`;
  }
  if (note === 'likely-conversion') return 'Is this the same amount in other units, and is the conversion right?';
  if (note === 'limit-differs') {
    return 'Is the limit the same in both, or was it turned round, such as ‘at least’ for ‘at most’ or ‘after’ for ‘before’?';
  }
  if (note === 'weekday-differs') return 'Do both name the same day of the week?';
  if (note === 'places-exchanged' && originalValue !== undefined && otherValue !== undefined) {
    return `Does ${other} mean ${quoted(originalValue)} here, as ${original} does, or ${quoted(otherValue)}?`;
  }
  if (note === 'unit-differs' && onlySignDiffers(finding)) return 'Are both below zero, or both above it?';
  if (note === undefined && mayBeThousands(finding)) return 'Is it the same amount for readers of both languages?';
  if (originalValue !== undefined && otherValue !== undefined) {
    return `Should ${other} say ${quoted(originalValue)} here, as ${original} does?`;
  }
  return added
    ? `Where does ${quoted(otherValue ?? '')} in ${other} come from?`
    : `Is ${quoted(originalValue ?? '')} in ${other} in another form, or was it left out?`;
}

export const askLabel = (mode: Mode): string => (mode === 'translation' ? 'Ask a speaker' : 'Ask the author');
export const nothingCorresponds = (names: SideNames, side: Side): string =>
  `Nothing in ${names.the[side]} was paired with this passage.`;
export const englishOf = (): string => 'Rough English translation';
/** Introduces the cells that stand before a cell, since a date alone does not say what it is for. */
export const beforeInTable = (): string => 'Before it in the table:';

export const verdict = (value: Verdict): string => (value === 'fine' ? 'Fine as it is' : 'Needs a change');
export const verdictsFor = (number: number): string => `Your view of place ${number}`;
export const addNote = (): string => 'Add a note';
export const noteFor = (number: number): string => `Your note on place ${number}`;
export const showInDocument = (): string => 'Show in the document';
export const carriedOver = (): string => 'You marked this before the list was refreshed. The checks no longer flag it.';
/** On paper, where the buttons are left out. */
export const markedAs = (value: Verdict | undefined): string =>
  value === undefined ? '' : value === 'fine' ? 'Marked as fine as it is.' : needsChange();

export const looseHeading = (): string => 'Notes without a place';
export const looseExplained = (): string =>
  'The passages that these notes were about have changed, and the checks no longer flag them. The notes stay here until you remove them.';
export const removeLoose = (): string => 'Remove these notes';
export const marksDropped = (marks: number): string =>
  `${count(marks, 'mark was', 'marks were')} left out, because the passage has changed and the checks no longer flag it.`;

export const listView = (): string => 'Places to look at';
export const documentView = (): string => 'Whole document';
export const resultViews = (): string => 'Ways to read the results';
export const previousPlace = (): string => 'Previous';
export const nextPlace = (): string => 'Next';
export const keysHint = (): string => 'Alt + ↑ ↓';
export const placePosition = (position: number, places: number): string =>
  position > 0 ? `${position} of ${places}` : count(places, 'place', 'places');
export const reviewed = (done: number, places: number): string => `${done} of ${places} marked`;
export const placeNumber = (number: number): string => `Place ${number}`;
export const placeButton = (number: number, check: CheckId): string =>
  `Place ${number}: ${CHECK_LABELS[check].toLowerCase()}. Show it in the list`;
export const documentPlaces = (): string => 'Places';
export const documentExplained = (places: number): string =>
  `Both versions, passage by passage, as the checks paired them.${places > 0 ? ' Each number leads to that place in the list.' : ''}`;

const asSentence = (text: string): string => (text.endsWith('.') ? text : `${text}.`);

export const resultsReady = (counts: Tally, mode: Mode, heading = summary(counts, mode)): string =>
  `The comparison is ready. ${asSentence(heading)}`;

// Examples -----------------------------------------------------------------------

/** What an example shows about the checks themselves. */
export function exampleNote(planted: number, listed: number, later: number, missed: string[]): string {
  const parts = [
    `This example has ${numberWord(planted)} planted ${planted === 1 ? 'error' : 'errors'}, and the checks list ${numberWord(listed)} of them as main findings.`,
  ];
  if (later > 0) {
    parts.push(`${capital(numberWord(later))} more can be confirmed after the translation into English.`);
  }
  if (missed.length > 0) {
    parts.push(`The checks never find ${missed.length === 1 ? 'this one' : 'these'}: ${list(missed)}.`);
  }
  return parts.join(' ');
}

// Limits --------------------------------------------------------------------------

export const limitsHeading = (): string => 'Errors that these checks miss';

/** Errors that are counted together beside the results, each with a name that fits 'missed about 1 in 4 …'. */
export type ErrorGroup = Exclude<CheckId, 'passage'> | 'added-negation' | 'sentence' | 'paragraph' | 'added-passage';

const PLANTED: Record<ErrorGroup, string> = {
  negation: 'lost negatives',
  'added-negation': 'added negatives',
  sentence: 'sentences that were left out',
  paragraph: 'paragraphs that were left out',
  'added-passage': 'added sentences',
  obligation: 'changed words of obligation',
  number: 'changed numbers',
  date: 'changed dates',
  time: 'changed times',
  link: 'changed links',
};

/** 'about 1 in 4'. A share is never rounded down to none or up to all. */
export function shareInWords(share: number): string {
  if (share <= 0) return 'none';
  if (share < 0.01) return ['fewer than 1', 'in', '100'].join(TIE);
  if (share >= 1) return 'all';
  if (share > 0.92) return 'nearly all';
  const { part, of } = plainShare(share);
  return `about ${[part, 'in', of].join(TIE)}`;
}

const testedIn = (lang: LangCode, mode: Mode): string => (mode === 'rewrite' ? 'English rewrites' : languageName(lang));

/** What the tests counted for one group of errors. */
interface Counted {
  planted: number;
  caught: number;
  /** Undefined when the file does not tell main findings from hints. */
  caughtMain?: number | undefined;
}

/** Below this share, the difference between main findings and hints is not worth a clause. */
const WORTH_SAYING = 0.1;

function onlyHints({ planted, caught, caughtMain = caught }: Counted): string {
  const share = (caught - caughtMain) / planted;
  if (share < WORTH_SAYING) return '';
  return `, and found ${caughtMain === 0 ? 'the others' : shareInWords(share)} only as weaker hints`;
}

/** 'about 1 in 4 lost negatives in Spanish (300 tested), and found about 1 in 6 only as weaker hints'. */
export function missedShare(group: ErrorGroup, counted: Counted, where = ''): string {
  const { planted, caught } = counted;
  const size = `${planted.toLocaleString('en-GB')} tested${planted < SMALL_TEST ? ', a small test' : ''}`;
  const share = planted === caught ? 'none of the' : shareInWords(1 - caught / planted);
  return `${share} ${PLANTED[group]}${where} (${size})${onlyHints(counted)}`;
}

export const missedInTests = (group: ErrorGroup, lang: LangCode, mode: Mode, counted: Counted): string =>
  `In tests, these checks missed ${missedShare(group, counted, ` in ${testedIn(lang, mode)}`)}.`;
export const alsoMissed = (): string => 'They also missed:';

/** 'They missed none of the changed dates (213 tested) or the changed links (300 tested).' */
export function missedNone(results: { group: ErrorGroup; planted: number }[]): string {
  const named = results.map(
    ({ group, planted }) => `the ${PLANTED[group]} (${planted.toLocaleString('en-GB')} tested${planted < SMALL_TEST ? ', a small test' : ''})`,
  );
  return `They missed none of ${list(named, 'or')}.`;
}

export const notTested = (group: 'negation' | 'number', lang: LangCode, mode: Mode): string =>
  `There are no test results for ${PLANTED[group]} in ${testedIn(lang, mode)}, so it is not known how many are missed.`;

export const noEvidence = (): string =>
  'The test results could not be loaded, so the page cannot say how many errors these checks miss. Please rely on them less.';

const rateInWords = (rate: number, none: string): string => (rate === 0 ? none : rate < 0.1 ? 'fewer than 0.1' : rate.toFixed(1));

export function falseFlagsInTests(all: number, main: number | undefined, sentences: number): string {
  const among = main === undefined || all === 0 ? '' : `, ${rateInWords(main, 'none')} of them among the main findings`;
  return `In ${sentences} sentences without a planted error, about two pages, the checks raised ${rateInWords(all, 'no')} false flags on average${among}.`;
}

/** The texts behind the figures, as the results file names them. */
const TEXTS: Readonly<Record<string, string>> = {
  'WMT24++': 'news, social media posts, speech transcripts and stories translated by people (WMT24++)',
  'Invented letters': 'letters of the kinds that offices send, written and translated by a language model',
  'FLORES-200 and NTREX-128': 'news, non-fiction for children and a travel guide translated by people (FLORES-200 and NTREX-128)',
  'GOV.UK, heavier rewrites': 'GOV.UK guidance rewritten by two language models into easy English or to about half its length',
  'GOV.UK, light rewrites': 'GOV.UK guidance put into plain English or polished by two language models',
};

/** Where the figures come from, and whether those texts had been read before the rules were last changed. */
export function testedOn(sources: { corpus: string; use?: Use | undefined }[]): string {
  const names = [...new Set(sources.map(({ corpus }) => TEXTS[corpus] ?? corpus))];
  if (names.length === 0) return '';
  const from = `These figures come from ${list(names)}.`;
  if (sources.some(({ use }) => use === 'second use')) {
    return `${from} Those texts had been read once before the rules were last changed, so the figures may be kinder than your texts will be.`;
  }
  return sources.every(({ use }) => use === 'untouched') ? `${from} The texts were read once, after the rules had been fixed.` : from;
}

/** What the judge said of the main findings on text without a planted error. */
export function judgedFlags({ real, harmless, false: none, unsure, unjudged }: Verdicts, judge: Judge | undefined): string {
  const judged = real + harmless + none + unsure;
  if (judged === 0) return '';
  const parts = [
    `${none} to point to no difference`,
    ...(harmless > 0 ? [`${harmless} to a true difference that changes nothing for the reader`] : []),
    ...(real > 0 ? [`${real} to a real difference that could mislead a reader`] : []),
    ...(unsure > 0 ? [`${unsure} to be undecidable from the texts`] : []),
  ];
  const who = judge ? `${judge.by}, a language model,` : 'A language model';
  const left = unjudged > 0 ? ` ${count(unjudged, 'further main finding was', 'further main findings were')} not judged.` : '';
  return `${who} read the ${count(judged, 'main finding', 'main findings')} on those texts without being told how they arose. It judged ${list(parts)}.${left} No person has checked these verdicts.`;
}

export const missedHeading = (): string => 'Share of errors missed';
export const notCheckedHeading = (): string => 'Not checked here';
export const translatorHeading = (): string => 'Uses that need a qualified translator';
export const expertHeading = (): string => 'Uses that need an expert';

/** What a check that did not run would have covered, and why it did not. */
export function notRun({ check, reason }: CheckRun, lang: LangCode, hasModel: boolean): string {
  const name = lang === OTHER_LANGUAGE ? 'this language' : languageName(lang);
  if (reason === 'rewrite-only') {
    return 'Words such as ‘must’, ‘should’ and ‘may’. They are compared only between two English texts.';
  }
  if (reason === 'needs-translation') {
    return hasModel
      ? 'Missing passages. In a text this short, the check needs the translation into English.'
      : `Missing passages. The text is too short for this check, and there is no translation model for ${name}.`;
  }
  if (check === 'date') return `Names of months, because the page has no word list for ${name}. The figures in dates were compared.`;
  const why = `because the page has no tested word list for ${name}`;
  return `${capital(CHECKS_OFFERED[check])}, ${why}.${hasModel ? ' The translation into English adds this check.' : ''}`;
}

export const checkSwitchedOff = (check: CheckId, lang: LangCode): string =>
  `${capital(CHECKS_OFFERED[check])}. In tests, this check raised too many false flags in ${languageName(lang)}, so its results are left out.`;

/** For findings that rest on the word list, where the English version is read as well. */
export const wordListSwitchedOff = (lang: LangCode): string =>
  `Negatives that only the word list is sure of, and not the English version. In tests, they were false too often in ${languageName(lang)}, so they are left out.`;

/** For a check that is shown without the hints that it gives. */
export function hintsSwitchedOff(check: CheckId, lang: LangCode, mode: Mode): string {
  const such = check === 'number' ? ', such as those missing or added with no other in their place, and amounts that may have been put into other units' : '';
  const what = check === 'passage' ? 'added or missing passages' : CHECKS_OFFERED[check];
  return `${capital(what)} that the check is less sure of${such}. In tests, such hints were false too often in ${testedIn(lang, mode)}, so they are left out.`;
}

export const onlyWholeParagraphs = (): string =>
  'Sentences that were left out or added. Without the translation into English, only a missing paragraph can be noticed.';

/** `reads` says whether the checks know limits such as 'at least', and words such as 'thousand', in this language. */
export function neverChecked(mode: Mode, lang: LangCode, reads: { limits: boolean; multipliers: boolean }): string[] {
  const name = lang === OTHER_LANGUAGE ? 'this language' : languageName(lang);
  return [
    'Names, tone, fluency, wrong words, and who is to do what.',
    'Conditions such as ‘only if’ and ‘provided that’.',
    'The period of a rate in most phrases, as in ‘once a week’ for ‘once a day’ or ‘per month’ for ‘per week’, and ‘once’ in place of ‘twice’ or the reverse.',
    ...(mode === 'translation' ? ['Two figures that changed places within one sentence.'] : []),
    'One of two equal figures, dates or times in a sentence, if it is left out, added, replaced by another that the sentence also holds, or, often, given another unit, as in ‘4 tablets 4 times a day for 2 weeks’ or ‘2 tablets 4 times a day for 2 months’ for ‘2 tablets 4 times a day for 2 weeks’.',
    `The order of the groups of digits in a telephone number or a reference number, the signs < and >, and ${mode === 'translation' ? '‘half’, ‘one’ and ‘two’ in words, which can pass for one another' : '‘half’ in place of ‘one’ or the reverse'}.`,
    ...(mode === 'translation'
      ? [`A figure such as ‘5.000’ or ‘5,000’ in ${name} beside ‘5’ in the English, because the point or the comma may mark thousands or decimals.`]
      : []),
    ...(reads.multipliers
      ? []
      : [`Words such as ‘thousand’ and ‘million’ in ${name}, which the page cannot read. An amount with the wrong word can pass, and so can one that is 100, 1,000 or a million times smaller than in the English.`]),
    ...(reads.limits
      ? []
      : [`Days of the week, units in words, and limits such as ‘at least’ and ‘before’, because the page has no word list for them in ${name}.`]),
    'Headers and footers of Word files, pictures and scans.',
    'Decimals written with a raised dot, as in ‘13·4’, and times with raised minutes, as in ‘14³⁰’. They are misread, so a finding about them may be false or missing.',
  ];
}

const mayHarm = 'Where a mistake could harm somebody, as in health information for patients, consent forms, medicines, legal notices, safety instructions and emergencies';
export const translatorNeeded = (): string =>
  `${mayHarm}, have the translation checked by a qualified translator who did not make it, whatever this page shows.`;
export const expertNeeded = (): string =>
  `${mayHarm}, have the rewrite checked by somebody qualified in the subject, whatever this page shows.`;

export const allFigures = (lang: LangCode, mode: Mode): string => `All the test figures for ${testedIn(lang, mode)}`;
/** Said of links that would otherwise take the reader away from the texts. */
export const inNewTab = (): string => '(opens in a new tab)';

// Translation into English ----------------------------------------------------------

export const translateButton = (): string => 'Also translate it back into English on this computer';

/**
 * What the translation adds in this language. 'firmer' is for a language in
 * which the word list alone gives hints only.
 */
export type NegativesGain = 'new' | 'firmer' | 'none';

export function translationOffer(lang: LangCode, negatives: NegativesGain, model?: 'downloaded' | number): string {
  const name = languageName(lang);
  const gains: Record<NegativesGain, string> = {
    new: `The checks can then look for lost negatives and missing sentences in ${name}.`,
    firmer: `The checks can then look for missing sentences, and they can be surer of a lost ‘not’, which word lists alone often get wrong in ${name}.`,
    none: 'The checks can then look for missing sentences.',
  };
  const cost =
    model === 'downloaded'
      ? `The model for ${name} is already on this computer.`
      : `It downloads ${model === undefined ? 'a small model' : megabytes(model)} once. Your text is not sent anywhere.`;
  return `This adds a rough English version under each passage. ${gains[negatives]} ${cost}`;
}

export const translationUnavailable = (lang: LangCode): string =>
  lang === OTHER_LANGUAGE
    ? 'A translation into English is offered only for the languages in the list.'
    : `This site has no translation model for ${languageName(lang)}, so it cannot turn the text back into English.`;
export const browserCannotTranslate = (): string =>
  'This browser cannot run the translation into English. The other checks work as usual.';

export const downloading = (loaded: number, total: number): string =>
  `Downloading: ${Math.round(loaded / 1e6)} of ${megabytes(total)}`;
export const readingStored = (): string => 'Reading the model from this computer…';
export const startingModel = (): string => 'Starting the model…';
export const translating = (done: number, total: number): string =>
  `Translating: ${done} of ${count(total, 'passage', 'passages')}`;
export const cancelButton = (): string => 'Cancel';
export const cancelled = (): string => 'The translation was cancelled. Your results are as they were.';
export const tryAgain = (): string => 'Try again';

export function translateError(code: TranslateErrorCode, lang: LangCode): string {
  const errors: Record<TranslateErrorCode, string> = {
    offline: 'The model could not be downloaded. Check the internet connection and try again.',
    unavailable: `The model for ${languageName(lang)} is not on this site at the moment. Please try again later.`,
    checksum:
      'The downloaded file was not the expected one, so it was not used. Some office networks change files on the way. Try again, or try from another network.',
    'no-memory':
      'This computer does not have enough free memory for the translation. Close some programs or browser tabs and try again.',
    unsupported: 'This browser cannot run the translation. A current version of Chrome, Edge, Firefox or Safari can.',
    cancelled: cancelled(),
    engine: 'The translation stopped because of a fault. Your results are as they were. Please try again.',
  };
  return errors[code];
}

export const translationDone = (lang: LangCode, counts: Tally, mode: Mode): string =>
  `The ${languageName(lang)} was translated back into English and the list was refreshed. ${asSentence(summary(counts, mode))}`;
/** After a second comparison of a text that was not touched. */
export const translationKept = (lang: LangCode): string =>
  `The ${languageName(lang)} has not changed, so its English versions from before were used again.`;

export const translationCaution = (): string =>
  'The English versions come from a small model and contain mistakes, also in figures. They help you to find your place, and only a speaker can judge the translation.';
export const marksKept = (): string => 'Your marks and notes were kept.';

// Questions to take away --------------------------------------------------------------

export const questionsTitle = (mode: Mode): string =>
  mode === 'translation' ? 'Questions for your translator' : 'Questions for the author';

export function questionsFrom(names: SideNames, files: Record<Side, string | undefined>, date: Date): string {
  const called = (side: Side): string => `${names.heading[side]}${files[side] ? ` (${files[side]})` : ''}`;
  return `${called('original')} and ${called('other')}, compared on ${longDate(date)}.`;
}

export const questionsLimits = (mode: Mode): string =>
  `An automatic comparison pointed to these places. It does not judge the ${version(mode)} as a whole, and a passage that is not listed may still be wrong. ${howMuchMissed(mode)} Each place is a question, and the answer may be that nothing is wrong.`;

/** Printed and copied with the questions, because the sheet is what gets filed or forwarded. */
export const questionsWhenToAsk = (mode: Mode): string => (mode === 'translation' ? translatorNeeded() : expertNeeded());

export const questionsLeftOut = (fine: number): string =>
  fine === 0 ? '' : `Left out: ${count(fine, 'place', 'places')} marked as fine. The numbers are those of the list on the page.`;

export const lessCertain = (): string => 'Less certain';
export const lessCertainExplained = (): string =>
  'The checks are less sure of the places below, and many have a harmless reason.';

export const questionsNone = (mode: Mode): string =>
  `No question was raised. That is no sign that the ${version(mode)} is right.`;
export const questionNote = (): string => 'Note';
export const questionAnswer = (): string => 'Answer';
export const needsChange = (): string => 'Marked as needing a change.';
export const backToResults = (): string => 'Back to the results';
export const printButton = (): string => 'Print';
export const copyButton = (): string => 'Copy as text';
export const copied = (): string => 'The questions were copied.';
export const copyFailed = (): string => 'The browser did not allow copying. Select the text on this page and copy it yourself.';

// Evidence page -------------------------------------------------------------------------

export const evidenceMissing = (): string =>
  'The file with the test results could not be loaded, so there are no figures to show. Until it is there, please treat the checks as untested.';
export const evidencePartial = (dropped: number): string =>
  `${count(dropped, 'row of the results file could not be read and is', 'rows of the results file could not be read and are')} left out below.`;
export const evidenceEmpty = (): string => 'The results file holds no figures yet.';
export const evidenceNoLanguage = (name: string): string =>
  `There are no figures for ${name}, because the checks have not been tested there.`;
export const chooseFigures = (): string => 'Choose a language';
export const figuresShown = (name: string): string => `Figures shown: ${name}.`;

/**
 * Says how much of a share stands in the main list. A reader who sees only
 * the larger figure would expect a lost 'not' at the top of the page.
 */
export function hintsCounted(
  shares: { mode: Mode; error: string; planted: number; caught: number; caughtMain: number }[],
  untouched: boolean,
): string {
  const what: Readonly<Record<string, string>> = {
    'negation-removed': 'lost negatives',
    'sentence-dropped': 'missing sentences',
    'paragraph-dropped': 'missing paragraphs',
  };
  const parts = shares.map(({ mode, error, planted, caught, caughtMain }) => {
    const place = mode === 'translation' ? 'in translations' : 'in rewrites';
    return `${percentage(caught / planted)} of the ${what[error] ?? plantedError(error).toLowerCase()} ${place} (${percentage(caughtMain / planted)} as main findings)`;
  });
  const texts = untouched ? 'On the untouched texts, without' : 'Without';
  return parts.length === 0 ? '' : `The shares below count weaker hints as well. ${texts} the translation into English, the checks caught ${list(parts)}.`;
}

/** The test in which nobody told either system which pairs held an error. */
export function blindTest(
  { pairs, withError, intact, by }: { pairs: number; withError: number; intact: number; by: string },
  date: Date | undefined,
): string {
  const when = date ? `On ${longDate(date)}, the` : 'The';
  const how = by === '' ? '' : ` How the chatbot was asked: ${asSentence(by)}`;
  return `${when} same ${pairs} pairs of texts were given to StillSays and to a general chatbot. ${withError} of the pairs held one planted error and ${intact} held none, and neither was told which.${how}`;
}
export const blindColumns = (withError: number, intact: number): string[] => [
  'Checked by',
  `Pointed to the planted error, of ${withError}`,
  `Pointed to something in a pair without one, of ${intact}`,
  'Other places pointed to',
];

export const evidenceMade = (date: Date | undefined, checks: string): string =>
  `${date ? `Tested on ${longDate(date)}` : 'The date of the test is not stated'}${checks ? `, with version ${checks} of the checks` : ''}.`;

/** A system in the test beside a chatbot, with a note such as 'second use' where the pairs had been seen before. */
export const blindSystem = (by: string, note: string | undefined): string => (note ? `${by} (${note})` : by);
export const blindNote = (): string =>
  'StillSays 0.2.0 was given the pairs after its rules had been changed in view of the results of 0.1.0 on the same texts, so its row is a second use of them.';

/** How often a set of texts had been read, as a heading above its rows. */
export function sourceHeading(corpus: string, use: Use): string {
  const uses: Record<Use, string> = {
    untouched: 'read once, after the rules were fixed',
    'second use': 'second reading, after the rules were changed',
    'first use': 'first reading, with version 0.1.0',
  };
  return `${corpus}: ${uses[use]}`;
}

export type VerdictColumn = 'texts' | 'check' | 'sentences' | 'rate' | 'none' | 'harmless' | 'real' | 'unsure';
export function verdictColumn(column: VerdictColumn, sentences: number): string {
  const columns: Record<VerdictColumn, string> = {
    texts: 'Texts',
    check: 'Check',
    sentences: 'Sentences',
    rate: `Main findings in ${sentences} sentences`,
    none: 'No difference',
    harmless: 'Harmless difference',
    real: 'Real difference',
    unsure: 'Undecided',
  };
  return columns[column];
}
export const verdictsCaption = (name: string): string => `Main findings on text without a planted error in ${name}, as the judge saw them`;
export const verdictsPooledCaption = (): string => 'Main findings on text without a planted error, all languages together, as the judge saw them';
export function verdictsJudge(judge: Judge | undefined): string {
  const date = judge ? new Date(judge.date) : undefined;
  const when = date && !Number.isNaN(date.valueOf()) ? ` on ${longDate(date)}` : '';
  const who = judge ? `${judge.by}, a language model,` : 'A language model';
  return `${who} judged each finding on text without a planted error${when}. It saw the two passages but not the rule that raised the finding. No person has checked these verdicts.`;
}
export const checkName = (check: CheckId): string => capital(CHECKS_OFFERED[check]);
export const checkAndLayer = (check: CheckId, basis: Finding['basis']): string =>
  `${checkName(check)}, ${basis === 'rules' ? 'without translation' : 'after translation into English'}`;

const ERRORS: Readonly<Record<string, string>> = {
  'digit-changed': 'One digit changed',
  'digits-swapped': 'Two digits swapped',
  'factor-of-ten': 'Number ten times too large or too small',
  'number-replaced': 'Number replaced by another',
  'number-word-replaced': 'Number in words replaced by another',
  'link-changed': 'Web address changed',
  'email-changed': 'Email address changed',
  'negation-removed': 'Negative removed',
  'negation-added': 'Negative added',
  'must-to-should': '‘Must’ changed to ‘should’',
  'must-to-may': '‘Must’ changed to ‘may’',
  'will-to-may': '‘Will’ changed to ‘may’',
  'sentence-dropped': 'Sentence left out',
  'sentence-added': 'Sentence added',
  'paragraph-dropped': 'Paragraph, heading or list item left out',
};

/** A planted error in words. An unknown code stays readable: 'year-changed' gives 'Year changed'. */
export const plantedError = (code: string): string => ERRORS[code] ?? capital(code.replaceAll(/[-_]+/g, ' '));

const basisName = (basis: Finding['basis']): string =>
  basis === 'rules' ? 'without translation' : 'after translation into English';
export const rewritesOption = (): string => 'English rewrites';
/** Never rounded up to 100% or down to 0%, which would claim that nothing is missed or nothing is caught. */
export function percentage(share: number): string {
  if (share > 0.995 && share < 1) return 'over 99%';
  if (share > 0 && share < 0.005) return 'under 1%';
  return `${Math.round(share * 100)}%`;
}
export function intervalText(interval: Interval): string {
  const { low, high } = wholeInterval(interval);
  return `${low} to ${high}`;
}
export const smallTest = (): string => 'small test';

export type EvidenceColumn = 'error' | 'language' | 'caught' | 'interval' | 'main' | 'missed' | 'tested' | 'falseFlags' | 'falseMain' | 'shown';

export function evidenceColumn(column: EvidenceColumn, sentences: number): string {
  const columns: Record<EvidenceColumn, string> = {
    error: 'Planted error',
    language: 'Language',
    caught: 'Caught',
    interval: '95% interval',
    main: 'As a main finding',
    missed: 'Missed',
    tested: 'Tested',
    falseFlags: `False flags in ${sentences} sentences`,
    falseMain: 'Among main findings',
    shown: 'Shown as',
  };
  return columns[column];
}

export function shownAs(display: Display | undefined): string {
  const names: Record<Display, string> = { main: 'main finding', hint: 'weaker hint', off: 'left out' };
  return display === undefined ? 'not stated' : names[display];
}

export const notFoundThisWay = (): string => 'not found';
export const basisHeading = (basis: Finding['basis']): string =>
  basis === 'rules' ? 'Without the translation into English' : 'After the translation into English';

export const oneLanguageCaption = (name: string): string => `Planted errors in ${name}`;
export const errorCaption = (error: string, basis: Finding['basis']): string => `${plantedError(error)}, ${basisName(basis)}`;
/** Follows the caption where every row of a table comes from the same texts. */
export const captionCorpus = (caption: string, corpus: string): string => `${caption}. Texts from ${corpus}.`;
export const copyTable = (): string => 'Copy this table';
export const tableCopied = (): string => 'The table was copied. You can paste it into a spreadsheet.';
export const tableCopyFailed = (): string => 'The browser did not allow copying. Select the table and copy it yourself.';

// Around the page ------------------------------------------------------------------------

export const themeButton = (dark: boolean): string => (dark ? 'Light theme' : 'Dark theme');
export const newVersion = (): string => 'A newer version of this page is ready. Reloading clears the texts that you entered.';
export const reloadNow = (): string => 'Reload now';

// The copy for use without a connection, on the About page --------------------------------

export const keepCopyButton = (): string => 'Keep a copy on this computer';
export const removeCopyButton = (): string => 'Remove the copy';
export const copyNone = (): string => 'No copy of the site is kept in this browser.';
export const copyKeeping = (): string => 'Keeping a copy…';
export const copyKept = (): string => 'A copy of the site is kept in this browser, so its pages open without a connection.';
export const copyNotKept = (): string => 'The copy could not be kept. Check the internet connection and try again.';
export const copyTooSlow = (): string => 'The browser took too long to keep the copy, so it was not kept. Close any other tabs of this site, then reload this page and try again.';
export const copyRemovedMeanwhile = (): string =>
  'The copy was removed while it was being made, probably in another tab of this site, so it was not kept. Try again if you still want one.';

/** What the About page says once the visitor's request to keep the copy has ended. */
export function keepOutcome(outcome: KeepOutcome): string {
  const said: Record<KeepOutcome, () => string> = { kept: copyKept, failed: copyNotKept, 'timed out': copyTooSlow, removed: copyRemovedMeanwhile };
  return said[outcome]();
}

export const copyRemoving = (): string => 'Removing the copy…';
export const copyRemoved = (): string => 'The copy was removed, so the pages need a connection again.';
export const copyNotRemoved = (): string =>
  'The copy could not be removed. Clearing the data of this site in the settings of the browser removes it as well.';
export const copyUnavailable = (): string => 'This browser cannot keep a copy of the site, so the pages need a connection.';
