/**
 * Translations whose errors professional annotators marked under MQM, in the
 * form that bench/annotations.ts compares with the findings of the checks.
 *
 * Two releases are read, both under Apache-2.0 and pinned in
 * data/corpora.json: the MQM annotations of WMT24, English to Spanish
 * (google/wmt-mqm-human-evaluation), and round two of the main phase of
 * Bio-MQM, English to Spanish, French, Italian and Portuguese
 * (amazon-science/bio-mqm-dataset). Each becomes one item for each system and
 * segment, with every marked error placed in the text where it can be.
 *
 * The word lists that decide whether a marked error involves a number, a date
 * or a negation are written here on purpose and do not reuse the lexicons of
 * the checks, so that the choice of errors does not depend on the rules under
 * test.
 */

import type { LangCode } from '../src/engine/types.ts';
import pinned from './data/corpora.json' with { type: 'json' };
import { fetched } from './corpora.ts';

export type Side = 'source' | 'target';
export type Severity = 'minor' | 'major' | 'critical' | 'neutral';

export interface MarkedError {
  side: Side;
  /** Character offsets in the side's text, end exclusive, or null where the marked words could not be found. */
  start: number | null;
  end: number | null;
  text: string;
  /** As the release names it. */
  category: string;
  /** True for the accuracy categories (see ACCURACY for WMT24). */
  accuracy: boolean;
  omission: boolean;
  severity: Severity;
  /** How the span was placed: by the release's own marks, by its indices, by a search for the marked words, or not at all. */
  placed: 'marks' | 'index' | 'search' | 'none';
}

export interface AnnotatedItem {
  dataset: 'WMT24 MQM en-es' | 'Bio-MQM';
  lang: LangCode;
  system: string;
  /** True for a translation made by people. */
  human: boolean;
  doc: string;
  domain: string;
  order: number;
  source: string;
  target: string;
  errors: MarkedError[];
}

export const MAJOR: ReadonlySet<Severity> = new Set(['major', 'critical']);

const SEVERITIES: ReadonlySet<string> = new Set<Severity>(['minor', 'major', 'critical', 'neutral']);

/**
 * The severity that a release gives, in lower case. A value outside the four is
 * refused, since it would otherwise count silently as an error that is neither
 * major nor minor.
 */
export function severityOf(written: string, where: string): Severity {
  const severity = written.toLowerCase();
  if (!SEVERITIES.has(severity)) throw new Error(`${where}: unknown severity '${written}'`);
  return severity as Severity;
}

/** Both releases let annotators mark a fault of the English itself, which says nothing against the translation. */
export const sourceIssue = (error: MarkedError): boolean => /^source/i.test(error.category);

// Fetching -----------------------------------------------------------------------------------

const AGENT = { 'User-Agent': 'research-check' };

interface PinnedFile {
  path: string;
  bytes: number;
  sha256: string;
}

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** The WMT24 English-Spanish MQM file, fetched into .cache/corpora at its pinned revision. */
export async function wmtMqmFile(): Promise<string> {
  const { base, files } = pinned['WMT24 MQM'];
  const file = files.es as PinnedFile;
  return text(await fetched(`${base}/${file.path}`, `wmt24-mqm/${file.path.split('/').pop()}`, file, AGENT));
}

/** The Bio-MQM files of round two, fetched into .cache/corpora at their pinned revision, by language pair and file name. */
export async function bioMqmFiles(): Promise<{ pair: string; name: string; text: string }[]> {
  const { base, files } = pinned['Bio-MQM'];
  const all: { pair: string; name: string; text: string }[] = [];
  for (const [id, file] of Object.entries(files as Record<string, PinnedFile>)) {
    const [pair, name] = id.split('/') as [string, string];
    all.push({ pair, name, text: text(await fetched(`${base}/${file.path}`, `bio-mqm/${id}`, file, AGENT)) });
  }
  return all;
}

// WMT24 --------------------------------------------------------------------------------------

/** Categories of the WMT24 file that MQM 3.0 files under Accuracy. Terminology, locale conventions and fluency are kept apart. */
const ACCURACY = new Set(['mistranslation', 'addition', 'omission', 'untranslated', 'do_not_translate', 'mt_hallucination', 'wrong_named_entity']);

/** The text without its <v> marks, and the places of the marked stretches. */
function unmark(marked: string): { plain: string; spans: { start: number; end: number }[] } {
  let plain = '';
  const spans: { start: number; end: number }[] = [];
  let open: number | undefined;
  for (let at = 0; at < marked.length; ) {
    if (marked.startsWith('<v>', at)) {
      open = plain.length;
      at += 3;
    } else if (marked.startsWith('</v>', at)) {
      if (open !== undefined) spans.push({ start: open, end: plain.length });
      open = undefined;
      at += 4;
    } else {
      plain += marked[at];
      at += 1;
    }
  }
  return { plain, spans };
}

export interface WmtPreparation {
  rows: number;
  items: AnnotatedItem[];
  errors: number;
  /** Rows of an error whose words were not marked on either side. */
  unmarked: number;
}

/** One item for each system and segment of the WMT24 English-Spanish MQM file. Every segment was read by one annotator. */
export function wmtItems(tsv: string): WmtPreparation {
  const lines = tsv.split(/\r?\n/).filter((line) => line !== '');
  const header = lines[0]!.split('\t');
  const column = (name: string): number => {
    const index = header.indexOf(name);
    if (index < 0) throw new Error(`The WMT24 MQM file has no column '${name}'`);
    return index;
  };
  const at = Object.fromEntries(['system', 'doc', 'docSegId', 'globalSegId', 'source', 'target', 'category', 'severity'].map((name) => [name, column(name)]));
  const items = new Map<string, AnnotatedItem>();
  let rows = 0;
  let unmarked = 0;
  for (const line of lines.slice(1)) {
    const cells = line.split('\t');
    if (cells.length !== header.length) throw new Error(`A row of the WMT24 MQM file has ${cells.length} cells`);
    const get = (name: string): string => cells[at[name]!]!;
    if (get('doc') === 'canary') continue;
    rows += 1;
    const source = unmark(get('source'));
    const target = unmark(get('target'));
    const id = `${get('system')}\t${get('globalSegId')}`;
    let item = items.get(id);
    if (!item) {
      const doc = get('doc');
      item = {
        dataset: 'WMT24 MQM en-es', lang: 'es', system: get('system'), human: get('system').startsWith('ref'),
        doc, domain: /^test-en-([a-z]+)/.exec(doc)?.[1] ?? 'unknown', order: Number(get('docSegId')),
        source: source.plain, target: target.plain, errors: [],
      };
      items.set(id, item);
    } else if (item.target !== target.plain || item.source !== source.plain) {
      throw new Error(`The rows of ${id} disagree on the text`);
    }
    const category = get('category');
    if (category === 'No-error') continue;
    const marked = [...source.spans.map((span) => ({ side: 'source' as const, ...span })), ...target.spans.map((span) => ({ side: 'target' as const, ...span }))];
    if (marked.length === 0) unmarked += 1;
    const severity = severityOf(get('severity'), `WMT24 MQM ${id}`);
    for (const span of marked.length > 0 ? marked : [{ side: 'target' as const, start: null, end: null }]) {
      const words = span.start === null ? '' : (span.side === 'source' ? source.plain : target.plain).slice(span.start, span.end!);
      item.errors.push({
        side: span.side, start: span.start, end: span.end, text: words, category,
        accuracy: ACCURACY.has(category), omission: category === 'omission', severity, placed: span.start === null ? 'none' : 'marks',
      });
    }
  }
  const sorted = [...items.values()].sort((a, b) => a.system.localeCompare(b.system) || a.doc.localeCompare(b.doc) || a.order - b.order);
  return { rows, items: sorted, errors: sorted.reduce((sum, item) => sum + item.errors.length, 0), unmarked };
}

// Bio-MQM ------------------------------------------------------------------------------------

interface RawError {
  term: string;
  startIndex: number;
  endIndex: number;
  error_category: string;
  error_subcategory: string;
  severity: string;
}

interface RawRow {
  source: string;
  target: string;
  SEG_ID: string;
  DOC_ID: string;
  source_errors: RawError[];
  target_errors: RawError[];
}

const PAIRS: Readonly<Record<string, LangCode>> = { en2es: 'es', en2fr: 'fr', en2it: 'it', en2pt: 'pt' };

export interface BioPreparation {
  items: AnnotatedItem[];
  errors: number;
  /** Segments annotated a second time, by a second annotator, and left out. */
  secondAnnotations: number;
  placed: Record<'index' | 'search' | 'none', number>;
}

/**
 * One item for each system and segment of round two of Bio-MQM. The release
 * gives each error a start and an end index, end included. For about one error
 * in six the indices do not fall on the marked words, which are then searched
 * for in the same text, nearest to the given index. 'reference_r1.json', an
 * earlier version of 'reference.json' by the same annotator, is not fetched, so
 * that no translation counts twice.
 */
export function bioItems(files: readonly { pair: string; name: string; text: string }[]): BioPreparation {
  const placed = { index: 0, search: 0, none: 0 };
  const place = (raw: RawError, within: string): Pick<MarkedError, 'start' | 'end' | 'placed'> => {
    if (within.slice(raw.startIndex, raw.endIndex + 1) === raw.term) {
      placed.index += 1;
      return { start: raw.startIndex, end: raw.endIndex + 1, placed: 'index' };
    }
    if (raw.term !== '') {
      let best: number | undefined;
      for (let at = within.indexOf(raw.term); at >= 0; at = within.indexOf(raw.term, at + 1)) {
        if (best === undefined || Math.abs(at - raw.startIndex) < Math.abs(best - raw.startIndex)) best = at;
      }
      if (best !== undefined) {
        placed.search += 1;
        return { start: best, end: best + raw.term.length, placed: 'search' };
      }
    }
    placed.none += 1;
    return { start: null, end: null, placed: 'none' };
  };

  const items: AnnotatedItem[] = [];
  let secondAnnotations = 0;
  const ordered = [...files].sort((a, b) => a.pair.localeCompare(b.pair) || a.name.localeCompare(b.name));
  for (const { pair, name, text: json } of ordered) {
    const lang = PAIRS[pair];
    if (!lang || name === 'reference_r1.json') continue;
    const rows = JSON.parse(json.replace(/^\uFEFF/, '')) as RawRow[];
    const seen = new Set<string>();
    for (const row of rows) {
      // A few segments were annotated twice. The first annotation is kept, so that each segment has one annotator, as in WMT24.
      const id = `${row.DOC_ID}\t${row.SEG_ID}\t${row.source}\t${row.target}`;
      if (seen.has(id)) {
        secondAnnotations += 1;
        continue;
      }
      seen.add(id);
      const errors = (['source', 'target'] as const).flatMap((side) =>
        row[side === 'source' ? 'source_errors' : 'target_errors'].map((raw): MarkedError => ({
          side, ...place(raw, row[side]), text: raw.term, category: `${raw.error_category}/${raw.error_subcategory}`.replace(/\/$/, ''),
          accuracy: raw.error_category === 'Accuracy', omission: raw.error_subcategory === 'Omission',
          severity: severityOf(raw.severity, `Bio-MQM ${pair}/${name} ${row.DOC_ID}:${row.SEG_ID}`),
        })),
      );
      const system = name.replace(/\.json$/, '');
      items.push({
        dataset: 'Bio-MQM', lang, system, human: system === 'reference', doc: row.DOC_ID, domain: 'biomedical',
        order: Number(row.SEG_ID), source: row.source, target: row.target, errors,
      });
    }
  }
  // The files are not in reading order, so the segments are put back in the order of their numbers.
  items.sort((a, b) => a.lang.localeCompare(b.lang) || a.system.localeCompare(b.system) || a.doc.localeCompare(b.doc) || a.order - b.order);
  return { items, errors: items.reduce((sum, item) => sum + item.errors.length, 0), secondAnnotations, placed };
}

// Kinds of error -----------------------------------------------------------------------------

const BOUNDARY_START = String.raw`(?<![\p{L}\p{M}\p{Nd}])`;
const BOUNDARY_END = String.raw`(?![\p{L}\p{M}\p{Nd}])`;

function words(list: string): RegExp {
  const body = list.trim().split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return new RegExp(`${BOUNDARY_START}(?:${body})${BOUNDARY_END}`, 'iu');
}

/** Cardinals from two upwards, multipliers and a few words for a share or a multiple. 'One' is left out, since it is also an article. */
const NUMBER_WORDS: Readonly<Record<string, string>> = {
  en: 'two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred hundreds thousand thousands million millions billion billions trillion dozen dozens half twice double triple',
  es: 'dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintidós veintitrés veinticuatro veinticinco treinta cuarenta cincuenta sesenta setenta ochenta noventa cien ciento cientos doscientos doscientas trescientos trescientas cuatrocientos quinientos seiscientos setecientos ochocientos novecientos mil miles millón millones billón billones docena docenas mitad doble triple',
  fr: 'deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize vingt vingts trente quarante cinquante soixante cent cents mille milliers million millions milliard milliards douzaine douzaines moitié double triple',
  it: 'due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove venti trenta quaranta cinquanta sessanta settanta ottanta novanta cento mille mila milione milioni miliardo miliardi dozzina dozzine metà doppio tripla triplo',
  pt: 'dois duas três quatro cinco seis sete oito nove dez onze doze treze catorze quatorze quinze dezesseis dezasseis dezessete dezassete dezoito dezenove dezanove vinte trinta quarenta cinquenta sessenta setenta oitenta noventa cem cento centenas mil milhares milhão milhões bilhão bilhões bilião biliões dúzia dúzias metade dobro triplo',
};

/**
 * Words that make a clause negative. 'Personne' is left out of French, since it
 * is also 'person'. Each entry must stand apart from the words beside it, so
 * the clitics n't and n' are found only where they are written apart, as in
 * tokenised text, and not in 'don't' or 'n'a'. In the two releases read here,
 * no major accuracy error turns on such a clitic alone, and the negation counts
 * come out the same when they are caught.
 */
const NEGATION_WORDS: Readonly<Record<string, string>> = {
  en: "not n't no never none nobody nothing neither nor without cannot nowhere",
  es: 'no nunca jamás ni sin nadie nada ningún ninguna ninguno ningunos ningunas tampoco',
  fr: "ne n' pas jamais sans aucun aucune aucuns rien ni non nul nulle nullement guère",
  it: 'non mai senza nessun nessuno nessuna niente nulla né neanche nemmeno neppure',
  pt: 'não nunca jamais sem nenhum nenhuma nenhuns nenhumas nada ninguém nem tampouco',
};

/** English 'may' and 'march' are verbs far more often than months. */
const AMBIGUOUS_ENGLISH = new Set(['may', 'march']);

const patterns = new Map<string, RegExp>();

function remembered(name: string, make: () => RegExp): RegExp {
  let pattern = patterns.get(name);
  if (!pattern) patterns.set(name, (pattern = make()));
  return pattern;
}

function listed(lists: Readonly<Record<string, string>>, lang: string): RegExp {
  const list = lists[lang];
  if (!list) throw new Error(`No word list for '${lang}'`);
  return words(list);
}

/** Names of months and weekdays in a language, from the platform's calendar data. */
function calendar(lang: string): RegExp {
  const names = new Set<string>();
  const month = new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'UTC' });
  const day = new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' });
  for (let index = 0; index < 12; index++) names.add(month.format(new Date(Date.UTC(2026, index, 15))).toLowerCase());
  for (let index = 0; index < 7; index++) names.add(day.format(new Date(Date.UTC(2026, 0, 5 + index))).toLowerCase());
  if (lang === 'en') for (const word of AMBIGUOUS_ENGLISH) names.delete(word);
  return words([...names].join(' '));
}

/** Character references such as '&#39;', which some systems left in their output, hold digits but no figure. */
const withoutEntities = (within: string): string => within.replace(/&#x?[0-9a-f]+;?/giu, ' ');

/**
 * A marked stretch longer than this is about a whole passage, such as a note
 * that a chatbot added to its translation, and a figure or a 'no' inside it
 * does not make the error one about that figure or that negation.
 */
export const LONGEST_TYPED_SPAN = 10;

const wordCount = (within: string): number => (within.match(/[\p{L}\p{Nd}]+/gu) ?? []).length;

export function involvesNumberOrDate(marked: string, lang: string): boolean {
  const plain = withoutEntities(marked);
  if (wordCount(plain) > LONGEST_TYPED_SPAN) return false;
  return /\p{Nd}/u.test(plain) || remembered(`number ${lang}`, () => listed(NUMBER_WORDS, lang)).test(plain) || remembered(`calendar ${lang}`, () => calendar(lang)).test(plain);
}

export function involvesNegation(marked: string, lang: string): boolean {
  const plain = withoutEntities(marked);
  if (wordCount(plain) > LONGEST_TYPED_SPAN) return false;
  return remembered(`negation ${lang}`, () => listed(NEGATION_WORDS, lang)).test(plain);
}

/**
 * Figures written in digits, without their separators, so that '6.000', '6,000'
 * and '6 000' agree. Anything that is not a digit in some script is removed.
 * '\D' would also remove digits outside ASCII, and every figure written in them
 * would then agree with every other.
 */
export function figures(within: string): string[] {
  return (withoutEntities(within).match(/\p{Nd}+(?:[.,\u00a0\u2009\u202f]\p{Nd}+| \p{Nd}{3}(?!\p{Nd}))*/gu) ?? []).map((figure) => figure.replace(/\P{Nd}/gu, ''));
}

/** True when the marked words hold a figure in digits that the other side of the segment lacks. */
export function figureDiffers(marked: string, otherSide: string): boolean {
  const there = new Set(figures(otherSide));
  return figures(marked).some((figure) => !there.has(figure));
}

/** True when two stretches overlap. A zero-width mark, such as a point of omission, counts when it touches the other stretch. */
export function overlaps(a: { start: number; end: number }, b: { start: number | null; end: number | null }): boolean {
  if (b.start === null || b.end === null) return false;
  const bEnd = Math.max(b.end, b.start + 1);
  return a.start < bEnd && b.start < Math.max(a.end, a.start + 1);
}

/**
 * The pieces of the decimals in a sentence that writes them with a raised dot,
 * as in '13·4 per cent', the house style of The Lancet and some other British
 * medical journals. The number check of version 0.2.0 reads '13·4' as the two
 * figures 13 and 4.
 */
export function raisedDotPieces(sentence: string): Set<string> {
  const pieces = new Set<string>();
  for (const [, whole, fraction] of sentence.matchAll(/(\d+)·(\d+)/gu)) pieces.add(whole!).add(fraction!);
  return pieces;
}
