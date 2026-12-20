/**
 * Cuts blocks into sentences. `Intl.Segmenter` does most of the work, and the
 * repairs below join the pieces that it cuts at abbreviations and initials.
 */
import type { Block, DocumentInput, LangCode, Segment } from './types.ts';
import { baseLanguage, knownMonths, lexiconFor } from './lexicon/index.ts';

/** Blocks up to this length stay whole, since cells and list items are read as one. */
const WHOLE_LIST_ITEM = 160;
const WHOLE_TABLE_CELL = 300;

/** Text without full stops, such as a pasted table, is cut so that it can still be paired. */
const LONGEST_SEGMENT = 1500;

const COMMON_ABBREVIATIONS = 'dr|prof|mr|mrs|ms|st|no|nr|tel|art|vs|cf|fig|vol|ed|approx|min|max';

/** Abbreviations that also end sentences or are words, so a figure must follow. */
const NEEDS_FIGURE = new Set(['no', 'nos', 'nr', 'n', 'art', 'arts', 'p', 'pp', 'pag', 'pág', 'fig', 'figs', 'par', 'para', 'str', 's', 'sf', 'c', 'cap', 'min', 'max', 'mar', 'sec', 'ed', 'al', 'all', 'on', 'os', 'im', 'ст', 'п', 'с', 'м', 'о']);

/** English words that open a sentence far more often than they follow an initial. */
const OPENERS = /^(?:The|A|An|It|It's|If|In|On|At|For|From|You|Your|We|Our|They|Their|He|She|His|Her|This|That|These|Those|There|And|But|Or|So|When|Where|What|Who|How|Why|Please|Do|Is|Are|Not|No|Yes|To|By|As|All|Some|Most|After|Before|However|Also|Then|Call|Ask|Tell|Take|Make|Contact)\b/;

/** Words before a single capital that is a label and not an initial: 'vitamin C.' */
const LABELLED = /(?:vitamin|hepatit|group|grup|type|typ|tip|plan|class|clas|klas|stage|stad|grade|figure|table|part|appendix|annex|option|phase|fase|section|block|unit|level|schedule|form|band|point|influenza|grip)\p{L}*$/iu;

const DATE_WORD = /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|GMT|BST|ET|EST|PT|CET|UTC)\b/;

const segmenters = new Map<LangCode, Intl.Segmenter>();

function segmenterFor(lang: LangCode): Intl.Segmenter {
  const known = segmenters.get(lang);
  if (known) return known;
  let created: Intl.Segmenter;
  try {
    created = new Intl.Segmenter(lang, { granularity: 'sentence' });
  } catch {
    // A malformed language code should not stop the comparison.
    created = new Intl.Segmenter('en', { granularity: 'sentence' });
  }
  segmenters.set(lang, created);
  return created;
}

const abbreviationSets = new Map<LangCode, Set<string>>();

function abbreviationsFor(lang: LangCode): Set<string> {
  const known = abbreviationSets.get(lang);
  if (known) return known;
  const own = lexiconFor(lang)?.lexicon.abbreviations ?? '';
  const set = new Set(`${COMMON_ABBREVIATIONS}|${own}`.split('|').filter((entry) => entry !== ''));
  abbreviationSets.set(lang, set);
  return set;
}

function endsInAbbreviation(left: string, right: string, lang: LangCode): boolean {
  const abbreviations = abbreviationsFor(lang);
  const last = /(\S+?)\.$/u.exec(left)?.[1]?.replace(/^[("'“‘«\[]+/u, '').toLowerCase();
  if (last === undefined) return false;
  const lastTwo = /(\S+\s\S+?)\.$/u.exec(left)?.[1]?.toLowerCase();
  if (lastTwo !== undefined && abbreviations.has(lastTwo)) return true;
  if (!abbreviations.has(last)) return false;
  return !NEEDS_FIGURE.has(last) || /^[\p{Nd}(]/u.test(right);
}

/** 'J. K. Rowling' or 'U.S. Senate', but not 'hepatitis B. You may'. */
function endsInInitial(left: string, right: string, lang: LangCode): boolean {
  const initial = /(^|[\s("'“‘«.\-])(\p{Lu})\.$/u.exec(left);
  if (!initial || !/^["“‘«(]?\p{Lu}/u.test(right)) return false;
  const before = left.slice(0, initial.index);
  if (initial[1] === '.') return lang === 'en' && !OPENERS.test(right);
  if (LABELLED.test(before.trimEnd())) return false;
  return !OPENERS.test(right) || /^\p{Lu}\./u.test(right);
}

const monthPatterns = new Map<LangCode, RegExp | undefined>();

/** Matches a text that opens with the name of a month. */
function monthFor(lang: LangCode): RegExp | undefined {
  if (monthPatterns.has(lang)) return monthPatterns.get(lang);
  const names = knownMonths(lang)?.join('|').replace(/[.*+?^$()[\]\\{}]/g, '\\$&');
  const pattern = names === undefined ? undefined : new RegExp(`^(?:${names})(?![\\p{L}\\p{M}])`, 'iu');
  monthPatterns.set(lang, pattern);
  return pattern;
}

/** German writes 'im 2. Stock' with a capital after the full stop. */
const GERMAN_ORDINAL = /(?:^|\s)(?:i[mn]|am|an|auf|der|die|das|den|dem|des|zum|zur|vom|beim|ab|bis|seit|jede[mnrs]?|eine[mnrs]?)\s\d{1,2}\.$/iu;

/** A full stop that marks an ordinal: '3. Mai 2027', 'im 2. Stock', 'lata 90. XIX wieku'. */
function endsInOrdinal(left: string, right: string, lang: LangCode): boolean {
  // English writes '3 May', so that '3. May' is a number at the end of a sentence.
  if (lang === 'en' || !/(?:^|[\s(])\p{Nd}{1,2}\.$/u.test(left)) return false;
  return monthFor(lang)?.test(right) === true || /^[IVXL]{1,6}\s+\p{Ll}/u.test(right) || (lang === 'de' && GERMAN_ORDINAL.test(left));
}

function shouldJoin(before: string, right: string, lang: LangCode): boolean {
  if (!/[\p{L}\p{N}]/u.test(right)) return true;
  // Only the last words matter, and a paragraph can be very long.
  const left = before.slice(-60);
  // A sentence does not open with a small letter, in scripts that have them.
  if (/^["'“‘«(]?\p{Ll}/u.test(right) && !/\n\s*$/u.test(left)) return true;
  const trimmed = left.trimEnd();
  if (before.length <= 6 && /^[(]?(?:\p{Nd}{1,3}|\p{L}|[ivx]{1,4})[.)]$/iu.test(trimmed)) return true;
  if (/[ap]\.\s?m\.$/i.test(trimmed)) return DATE_WORD.test(right);
  return endsInAbbreviation(trimmed, right, lang) || endsInInitial(trimmed, right, lang) || endsInOrdinal(trimmed, right, lang);
}

/** In Indic text a typed '|' often stands for the danda. */
const TYPED_DANDA = /(?<=[ऀ-ൿ]\s?\|)\s+/u;

export function splitSentences(text: string, lang: LangCode): string[] {
  const code = baseLanguage(lang);
  const pieces = Array.from(segmenterFor(lang).segment(text), (piece) => piece.segment).flatMap((piece) =>
    piece.includes('|') ? piece.split(TYPED_DANDA) : [piece],
  );
  const sentences: string[] = [];
  for (const piece of pieces) {
    const previous = sentences[sentences.length - 1];
    if (previous !== undefined && shouldJoin(previous, piece.trimStart(), code)) sentences[sentences.length - 1] = previous + piece;
    else sentences.push(piece);
  }
  return sentences.map((sentence) => sentence.trim()).filter((sentence) => sentence !== '');
}

function staysWhole(block: Block): boolean {
  if (block.kind === 'heading') return true;
  if (block.kind === 'list-item') return block.text.length <= WHOLE_LIST_ITEM;
  if (block.kind === 'table-cell') return block.text.length <= WHOLE_TABLE_CELL;
  return false;
}

function cutLong(text: string): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > LONGEST_SEGMENT) {
    const start = rest.slice(0, LONGEST_SEGMENT);
    const breaks = [/\n(?!.*\n)/s, /[;:।،؛](?=\s)(?!.*[;:।،؛]\s)/s, /,(?=\s)(?!.*,\s)/s, /\s(?!.*\s)/s].map((mark) => start.search(mark));
    const found = breaks.find((at) => at >= LONGEST_SEGMENT / 2);
    // Without any space, only a pair of surrogates must stay together.
    const at = found ?? (/[\uD800-\uDBFF]$/.test(start) ? LONGEST_SEGMENT - 2 : LONGEST_SEGMENT - 1);
    pieces.push(rest.slice(0, at + 1).trim());
    rest = rest.slice(at + 1).trim();
  }
  return [...pieces, rest].filter((piece) => piece !== '');
}

/** The sentences of a document in order. Empty blocks leave no segment. */
export function segment(input: DocumentInput): Segment[] {
  const segments: Segment[] = [];
  input.blocks.forEach((block, index) => {
    const whole = block.text.trim();
    if (whole === '') return;
    const texts = staysWhole(block) ? [whole] : splitSentences(whole, input.lang);
    for (const text of texts.flatMap(cutLong)) segments.push({ id: segments.length, block: index, kind: block.kind, text });
  });
  return segments;
}
