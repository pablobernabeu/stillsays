/**
 * Published translations of public-service leaflets on GOV.UK, as a source of
 * the evaluation: the patient leaflets of the NHS screening programmes in
 * England, published by the UK Health Security Agency (earlier Public Health
 * England) and NHS England, and the guides of the Homes for Ukraine scheme. The
 * guidance on Afghan resettlement is searched by the same rule, but none of its
 * pairs was kept. Each pair is an English page beside its published
 * translation. Both are fetched as HTML from the GOV.UK Content API and turned
 * into the simple Markdown that a paste would give (bench/leaflet-text.ts).
 * GOV.UK content is under the Open Government Licence v3.0.
 *
 * bench/data/leaflets.json keeps the address, dates and checksums of every
 * pair and the frozen division into parts, but none of their text. The texts
 * are kept in the ignored folder .cache/leaflets and checked against those
 * checksums whenever they are read.
 *
 *   node bench/leaflets.ts --discover   finds the pairs, fetches them, freezes the division and writes leaflets.json, once
 *   node bench/leaflets.ts              fetches what the cache lacks and checks every text against its checksum
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { LangCode } from '../src/engine/types.ts';
import { readText } from '../src/readers/index.ts';
import { root } from '../scripts/models.ts';
import { cacheFolder } from './corpora.ts';
import type { PairedDocument } from './documents.ts';
import { BENCH_LANGUAGES } from './languages.ts';
import { htmlToMarkdown } from './leaflet-text.ts';
import { APART, shapeOf } from './letter-run.ts';
import { randomFrom } from './random.ts';
import { paragraphsOf } from './rewrites.ts';

export const GOVUK = 'https://www.gov.uk';
const API = `${GOVUK}/api/content`;
/** Every request says no more than this about who sends it. */
const AGENT = 'research-check';
/** At most about three requests a second, well below what GOV.UK allows. */
const PAUSE_MS = 300;

export const LEAFLETS_FILE = resolve(root, 'bench/data/leaflets.json');
const textFolder = resolve(cacheFolder, 'leaflets');

// The rule that makes a pair ------------------------------------------------------------------

/** The seven collections of patient leaflets of the NHS screening programmes. */
export const COLLECTIONS = [
  '/government/collections/aaa-screening-information-leaflets',
  '/government/collections/bowel-cancer-screening-information-leaflets',
  '/government/collections/breast-screening-information-leaflets',
  '/government/collections/cervical-screening-information-leaflets',
  '/government/collections/diabetic-eye-screening-information-leaflets',
  '/government/collections/newborn-screening-information-leaflets',
  '/government/collections/screening-in-pregnancy-information-leaflets',
];

/** The detailed guides that this search of GOV.UK finds for the Homes for Ukraine scheme. */
export const HOMES_FOR_UKRAINE_SEARCH = `${GOVUK}/api/search.json?q=Homes%20for%20Ukraine&count=60&fields=link&filter_format=detailed_guide`;
/** Guidance for Afghan resettlement, with versions in Dari and Pashto. */
export const AFGHAN = '/government/publications/afghan-resettlement-information-and-guidance';

/** English attachments that are not the leaflet itself. */
const NOT_THE_LEAFLET = /audio|transcript|british sign language|\bBSL\b|easy read|large print|podcast|text summary|text description/i;

/** Some translations are filed without a locale or as English; their title names the language or is in another script. */
export const looksTranslated = (title: string): boolean =>
  /\((?:Arabic|Bengali|Bangla|Chinese|Farsi|Persian|French|Gujarati|Hindi|Italian|Lithuanian|Polish|Portuguese|Punjabi|Romanian|Russian|Somali|Spanish|Tamil|Turkish|Ukrainian|Urdu|Pashto|Albanian|Bulgarian|Hungarian|Greek|German|Latvian|Nepali|Slovak|Slovenian|Vietnamese|Traditional Chinese|Simplified Chinese)\)\s*$/i.test(title) ||
  (title.match(/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/gu) ?? []).length > 3;

/** Change notes that do not touch the wording of the English text. */
const NOT_A_TEXT_CHANGE = /translat|content type|page title|audio|podcast|BSL|sign language|video|animation|easy read|large print|PDF version|print version|landing page|in English in the title|alternative formats/i;

export interface GovukAttachment {
  attachment_type?: string;
  locale?: string | null;
  title?: string;
  url: string;
}

export interface GovukItem {
  title: string;
  locale?: string;
  document_type?: string;
  first_published_at?: string;
  public_updated_at?: string;
  withdrawn_notice?: unknown;
  details: {
    body?: string;
    attachments?: GovukAttachment[];
    change_history?: { public_timestamp: string; note: string }[];
  };
  links?: {
    available_translations?: { locale: string; base_path: string; title?: string }[];
    documents?: { base_path: string }[];
  };
}

const isHtml = (attachment: GovukAttachment): boolean => attachment.attachment_type === 'html';
/** The Content API gives an empty notice for a page that is not withdrawn. */
const isWithdrawn = (page: GovukItem): boolean =>
  typeof page.withdrawn_notice === 'object' && page.withdrawn_notice !== null && Object.keys(page.withdrawn_notice).length > 0;
const isEnglish = (attachment: GovukAttachment): boolean => !attachment.locale || attachment.locale === 'en';

/** The English leaflets of a publication, without its audio, sign-language, easy-read or translated versions. */
export const englishLeaflets = (publication: GovukItem): GovukAttachment[] =>
  (publication.details.attachments ?? []).filter(
    (attachment) => isHtml(attachment) && isEnglish(attachment) && !NOT_THE_LEAFLET.test(attachment.title ?? '') && !looksTranslated(attachment.title ?? ''),
  );

/** The translated HTML leaflets of a publication and of its editions in other languages, each once. */
export function translatedLeaflets(publication: GovukItem, editions: readonly { locale: string; item: GovukItem }[]): GovukAttachment[] {
  const found = (publication.details.attachments ?? []).filter((attachment) => isHtml(attachment) && !isEnglish(attachment));
  for (const { locale, item } of editions) {
    for (const attachment of item.details.attachments ?? []) {
      if (isHtml(attachment) && attachment.locale === locale && !found.some(({ url }) => url === attachment.url)) found.push(attachment);
    }
  }
  return found;
}

/**
 * Change notes dated after the given day, other than notes about translations,
 * formats or titles. Where there is one, the translation may follow an earlier
 * English text.
 */
export function laterChanges(history: GovukItem['details']['change_history'], since: string | undefined): string[] {
  if (!since) return [];
  return (history ?? [])
    .filter(({ public_timestamp: at, note }) => at.slice(0, 10) > since.slice(0, 10) && !NOT_A_TEXT_CHANGE.test(note))
    .map(({ public_timestamp: at, note }) => `${at.slice(0, 10)}: ${note.trim().replace(/\s+/g, ' ')}`);
}

/**
 * The letters of the script that most letters of a translation must be written
 * in. Only letters count, since digits and punctuation of the script, such as
 * Arabic-Indic digits, could otherwise make up for letters in another one.
 */
const lettersOf = (script: string): RegExp => new RegExp(String.raw`(?=\p{L})\p{Script=${script}}`, 'gu');
const SCRIPTS: Readonly<Record<string, RegExp>> = {
  ar: lettersOf('Arabic'), ur: lettersOf('Arabic'), fa: lettersOf('Arabic'), ps: lettersOf('Arabic'), ckb: lettersOf('Arabic'),
  hi: lettersOf('Devanagari'), bn: lettersOf('Bengali'), pa: lettersOf('Gurmukhi'), gu: lettersOf('Gujarati'), ta: lettersOf('Tamil'),
  uk: lettersOf('Cyrillic'), ru: lettersOf('Cyrillic'), bg: lettersOf('Cyrillic'), zh: lettersOf('Han'), ti: lettersOf('Ethiopic'),
};

/** Characters common in leaflets that are written in one way in simplified Chinese and in another in traditional Chinese. */
const SIMPLIFIED = /[这们为检筛医疗说时会个对过关还发与问题进给样经号务]/gu;
const TRADITIONAL = /[這們為檢篩醫療說時會個對過關還發與問題進給樣經號務]/gu;

const countOf = (text: string, pattern: RegExp): number => (text.match(pattern) ?? []).length;

/**
 * Whether a translation is written in the script of its language. For a
 * language written in Latin letters, more than half of the letters must be
 * Latin; the script cannot tell those languages apart. For any other, more
 * than half of the letters outside the Latin script must be in its script,
 * since names, abbreviations and addresses in Latin letters stand in many
 * translations and a Chinese character weighs more than a Latin letter. For
 * Chinese, simplified characters must not be fewer than traditional ones,
 * since StillSays compares simplified Chinese.
 */
export function inScriptOf(lang: LangCode, text: string): boolean {
  const script = SCRIPTS[lang];
  if (!script) {
    const letters = countOf(text, /\p{L}/gu);
    return letters > 0 && countOf(text, /\p{Script=Latin}/gu) / letters > 0.5;
  }
  const others = countOf(text, /(?!\p{Script=Latin})\p{L}/gu);
  if (others === 0 || countOf(text, script) / others <= 0.5) return false;
  return lang !== 'zh' || countOf(text, SIMPLIFIED) >= countOf(text, TRADITIONAL);
}

/** The languages that StillSays compares with English, which GOV.UK names by the same codes. */
const SUPPORTED = new Set<string>(BENCH_LANGUAGES.map(({ lang }) => lang));

// The frozen file -----------------------------------------------------------------------------

export type LeafletSource = 'nhs-screening-leaflets' | 'homes-for-ukraine' | 'afghan-resettlement';

/** Read in the pilot (seen), held back for findings on correct text (untouched), or used to plant errors in (planting). */
export type LeafletPart = 'seen' | 'untouched' | 'planting';

export const LEAFLET_PARTS: LeafletPart[] = ['seen', 'untouched', 'planting'];

export interface LeafletPage {
  url: string;
  firstPublished?: string | undefined;
  updated?: string | undefined;
  /** SHA-256 of the HTML body that the Content API gave. */
  bodySha256: string;
  /** SHA-256 of the Markdown that bench/leaflet-text.ts makes of it, which is what the checks read. */
  textSha256: string;
}

export interface LeafletPair {
  id: string;
  source: LeafletSource;
  lang: LangCode;
  part: LeafletPart;
  publication: string;
  title: string;
  english: LeafletPage;
  translation: LeafletPage;
}

export interface LeafletFile {
  about: string;
  fetched: string;
  licence: string;
  rule: string;
  excluded: Record<string, number>;
  division: {
    seed: string;
    rule: string;
    seenAsked: string[];
    counts: Record<LeafletPart, number>;
    byLanguage: Record<string, Record<LeafletPart, number>>;
    /** SHA-256 of the list of pairs, one to a line, each written as its id, its part and the bodySha256 of its English page and of its translation, separated by single spaces. */
    checksum: string;
  };
  pairs: LeafletPair[];
}

/**
 * The 13 pairs that were read before the division was drawn: the 12 of the
 * pilot of 19 December 2026 (colposcopy and colonoscopy, in six languages),
 * whose findings were read one by one, and one Arabic leaflet that was read
 * because it had broken letters.
 */
export const SEEN: readonly string[] = [
  ...['cervical-screening-colposcopy', 'bowel-cancer-screening-colonoscopy'].flatMap((leaflet) =>
    ['es', 'pl', 'ar', 'hi', 'ur', 'fr'].map((lang) => `nhs:${leaflet}:${lang}`),
  ),
  'nhs:bowel-cancer-screening-kit-how-to-use:ar',
];

/** The seed of the division, the date on which it was drawn. */
export const DIVISION_SEED = '20261220';

/**
 * Divides the pairs: those in `seen` are seen; in each language, the others are
 * shuffled in a seeded order, and the first half, rounded up, is untouched and
 * the rest is for planting. Dividing within each language keeps both halves in
 * every language that has at least two pairs left.
 */
export function divide(pairs: readonly Pick<LeafletPair, 'id' | 'lang'>[], seen: readonly string[], seed = DIVISION_SEED): Map<string, LeafletPart> {
  const parts = new Map<string, LeafletPart>();
  const languages = [...new Set(pairs.map(({ lang }) => lang))].sort();
  for (const lang of languages) {
    const rest: string[] = [];
    for (const { id } of pairs.filter((pair) => pair.lang === lang).sort((a, b) => a.id.localeCompare(b.id))) {
      if (seen.includes(id)) parts.set(id, 'seen');
      else rest.push(id);
    }
    const shuffled = randomFrom(`${seed}/${lang}`).sample(rest, Infinity);
    shuffled.forEach((id, index) => parts.set(id, index < Math.ceil(shuffled.length / 2) ? 'untouched' : 'planting'));
  }
  return parts;
}

export const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

export const divisionChecksum = (pairs: readonly LeafletPair[]): string =>
  sha256(pairs.map(({ id, part, english, translation }) => `${id} ${part} ${english.bodySha256} ${translation.bodySha256}`).join('\n'));

let frozenFile: LeafletFile | undefined;

export function leafletFile(): LeafletFile {
  if (!existsSync(LEAFLETS_FILE)) throw new Error('bench/data/leaflets.json is missing: run node bench/leaflets.ts --discover once');
  frozenFile ??= JSON.parse(readFileSync(LEAFLETS_FILE, 'utf8')) as LeafletFile;
  return frozenFile;
}

/** The pairs of one part, in the order of the file. */
export const leafletPairs = (part: LeafletPart, lang?: LangCode): LeafletPair[] =>
  leafletFile().pairs.filter((pair) => pair.part === part && (lang === undefined || pair.lang === lang));

/** Languages that have pairs in a part, in the order of priority of the evaluation. */
export const leafletLanguages = (part: LeafletPart): LangCode[] => {
  const present = new Set(leafletPairs(part).map(({ lang }) => lang));
  return BENCH_LANGUAGES.map(({ lang }) => lang).filter((lang) => present.has(lang));
};

// The cache ---------------------------------------------------------------------------------

/** Where the HTML body of a page is kept: the path of its address, made safe for any file system. */
export function cachePath(url: string, folder = textFolder): string {
  const name = url.replace(/^https?:\/\/[^/]+\//, '').replace(/[^A-Za-z0-9._-]+/g, '_');
  return resolve(folder, `${name.length > 150 ? `${name.slice(0, 120)}_${sha256(url).slice(0, 16)}` : name}.html`);
}

/** The Markdown that the checks read, after the kept body has been checked against both checksums. */
export function cachedText(page: LeafletPage, folder = textFolder): string {
  const path = cachePath(page.url, folder);
  if (!existsSync(path)) throw new Error(`${page.url} is not in the cache: run node bench/leaflets.ts`);
  const body = readFileSync(path, 'utf8');
  if (sha256(body) !== page.bodySha256) throw new Error(`${page.url}: the kept page does not match its checksum`);
  const text = htmlToMarkdown(body);
  if (sha256(text) !== page.textSha256) throw new Error(`${page.url}: the text made from the page does not match its checksum`);
  return text;
}

export interface LeafletDocument extends PairedDocument {
  /** Both sides were cut into the same blocks and sentences, so they share their numbers. */
  shared: boolean;
  source: LeafletSource;
}

/** One pair as the page would read two pasted texts. */
export function leafletDocument(pair: LeafletPair, english: string, translation: string): LeafletDocument {
  const [original, other] = [readText(english, 'en'), readText(translation, pair.lang)];
  const shared = shapeOf(original) === shapeOf(other);
  return {
    name: pair.id, corpus: 'leaflets', source: pair.source, shared,
    original: paragraphsOf(original, 0),
    other: paragraphsOf(other, shared ? 0 : APART),
  };
}

export const leafletDocuments = (lang: LangCode, part: LeafletPart): LeafletDocument[] =>
  leafletPairs(part, lang).map((pair) => leafletDocument(pair, cachedText(pair.english), cachedText(pair.translation)));

// Fetching ----------------------------------------------------------------------------------

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

let requests = 0;

/** One answer of GOV.UK, one request at a time, with a pause after each and a few tries when the server is busy. */
async function fetchJson<T>(address: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(address, { headers: { 'User-Agent': AGENT, Accept: 'application/json' } });
    requests++;
    await wait(PAUSE_MS);
    if (response.ok) return (await response.json()) as T;
    if (attempt >= 3 || response.status === 404 || response.status === 410) throw new Error(`GOV.UK answered ${response.status} for ${address}`);
    await wait(3000 * attempt);
  }
}

const known = new Map<string, Promise<GovukItem>>();
/** An item of the Content API, fetched once in a run. */
const item = (path: string): Promise<GovukItem> => {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (!known.has(clean)) known.set(clean, fetchJson<GovukItem>(`${API}${clean}`));
  return known.get(clean)!;
};

interface Candidate {
  id: string;
  source: LeafletSource;
  lang: string;
  publication: string;
  title: string;
  englishPath: string;
  translationPath: string;
  later: string[];
}

const slug = (path: string): string => path.split('/').pop()!;

async function screeningCandidates(excluded: Map<string, number>): Promise<Candidate[]> {
  const publications: string[] = [];
  for (const collection of COLLECTIONS) {
    for (const { base_path: path } of (await item(collection)).links?.documents ?? []) if (!publications.includes(path)) publications.push(path);
  }
  const found: Candidate[] = [];
  for (const path of publications) {
    const publication = await item(path);
    if (publication.document_type === 'document_collection') continue;
    const english = englishLeaflets(publication);
    const editions = [];
    for (const { locale, base_path: edition } of publication.links?.available_translations ?? []) {
      if (locale !== 'en') editions.push({ locale, item: await item(edition) });
    }
    const translated = translatedLeaflets(publication, editions);
    // Every reason in the file counts pairs, so a withdrawn publication counts once for each of its translations.
    if (isWithdrawn(publication)) {
      if (translated.length > 0) count(excluded, 'withdrawn', translated.length);
      continue;
    }
    if (english.length !== 1) {
      if (translated.length > 0) count(excluded, english.length === 0 ? 'no English HTML leaflet' : 'several English parts', translated.length);
      continue;
    }
    for (const attachment of translated) {
      const lang = attachment.locale!;
      if (!SUPPORTED.has(lang)) {
        count(excluded, 'language that StillSays does not compare');
        continue;
      }
      const translation = await item(attachment.url);
      found.push({
        id: `nhs:${slug(path)}:${lang}`, source: 'nhs-screening-leaflets', lang, publication: `${GOVUK}${path}`, title: publication.title,
        englishPath: english[0]!.url, translationPath: attachment.url,
        later: laterChanges(publication.details.change_history, translation.first_published_at),
      });
    }
  }
  return found;
}

async function homesForUkraineCandidates(excluded: Map<string, number>): Promise<Candidate[]> {
  const { results } = await fetchJson<{ results: { link: string }[] }>(HOMES_FOR_UKRAINE_SEARCH);
  const found: Candidate[] = [];
  for (const { link: path } of results) {
    const english = await item(path);
    for (const { locale: lang, base_path: edition } of english.links?.available_translations ?? []) {
      if (lang === 'en') continue;
      if (!SUPPORTED.has(lang)) {
        count(excluded, 'language that StillSays does not compare');
        continue;
      }
      const translation = await item(edition);
      // Each language is an edition of the same page, so a change to the English after the translation was last updated counts.
      found.push({
        id: `hfu:${slug(path)}:${lang}`, source: 'homes-for-ukraine', lang, publication: `${GOVUK}${path}`, title: english.title,
        englishPath: path, translationPath: edition,
        later: laterChanges(english.details.change_history, translation.public_updated_at),
      });
    }
  }
  return found;
}

async function afghanCandidates(excluded: Map<string, number>): Promise<Candidate[]> {
  const publication = await item(AFGHAN);
  const attachments = (publication.details.attachments ?? []).filter(isHtml);
  const found: Candidate[] = [];
  // The attachments come in threes: English, Dari, Pashto.
  attachments.forEach((english, at) => {
    if (!isEnglish(english)) return;
    for (const translated of attachments.slice(at + 1, at + 3).filter((attachment) => !isEnglish(attachment))) {
      const lang = translated.locale!;
      if (!SUPPORTED.has(lang)) {
        count(excluded, 'language that StillSays does not compare');
        continue;
      }
      found.push({
        id: `afg:${slug(english.url)}:${lang}`, source: 'afghan-resettlement', lang, publication: `${GOVUK}${AFGHAN}`, title: publication.title,
        englishPath: english.url, translationPath: translated.url, later: [],
      });
    }
  });
  for (const candidate of found) {
    const translation = await item(candidate.translationPath);
    candidate.later = laterChanges(publication.details.change_history, translation.first_published_at);
  }
  return found;
}

function count(counts: Map<string, number>, reason: string, by = 1): void {
  counts.set(reason, (counts.get(reason) ?? 0) + by);
}

function keep(url: string, body: string): LeafletPage {
  const path = cachePath(url);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
  return { url, bodySha256: sha256(body), textSha256: sha256(htmlToMarkdown(body)) };
}

async function discover(): Promise<LeafletFile> {
  const excluded = new Map<string, number>();
  const candidates = [
    ...(await screeningCandidates(excluded)),
    ...(await homesForUkraineCandidates(excluded)),
    ...(await afghanCandidates(excluded)),
  ].sort((a, b) => a.id.localeCompare(b.id));
  const kept: Omit<LeafletPair, 'part'>[] = [];
  for (const candidate of candidates) {
    const [english, translation] = [await item(candidate.englishPath), await item(candidate.translationPath)];
    // Two translations into one language would leave it open which of them a reader gets.
    if (candidates.filter(({ id }) => id === candidate.id).length > 1) count(excluded, 'two translations into one language');
    else if (candidate.later.length > 0) count(excluded, 'change note after the translation appeared');
    else if (!english.details.body || !translation.details.body) count(excluded, 'no text');
    else if (isWithdrawn(english) || isWithdrawn(translation)) count(excluded, 'withdrawn');
    else if (!inScriptOf(candidate.lang, htmlToMarkdown(translation.details.body))) count(excluded, 'not in the script of its language');
    else {
      kept.push({
        id: candidate.id, source: candidate.source, lang: candidate.lang, publication: candidate.publication, title: candidate.title,
        english: { ...keep(`${GOVUK}${candidate.englishPath}`, english.details.body), firstPublished: english.first_published_at, updated: english.public_updated_at },
        translation: {
          ...keep(`${GOVUK}${candidate.translationPath}`, translation.details.body),
          firstPublished: translation.first_published_at, updated: translation.public_updated_at,
        },
      });
    }
  }
  const parts = divide(kept, SEEN);
  const pairs: LeafletPair[] = kept.map((pair) => ({ ...pair, part: parts.get(pair.id)! }));
  const tally = (list: readonly LeafletPair[]): Record<LeafletPart, number> =>
    Object.fromEntries(LEAFLET_PARTS.map((part) => [part, list.filter((pair) => pair.part === part).length])) as Record<LeafletPart, number>;
  const languages = BENCH_LANGUAGES.map(({ lang }) => lang).filter((lang) => pairs.some((pair) => pair.lang === lang));
  return {
    about:
      'Pairs of an English GOV.UK page and its published translation: patient leaflets of the NHS screening programmes in England ' +
      '(UK Health Security Agency, earlier Public Health England, and NHS England) and guides of the Homes for Ukraine scheme. ' +
      `Each page can be fetched again from ${API}<path of its address>. This file holds addresses, dates and checksums, and none of the text.`,
    fetched: new Date().toISOString().slice(0, 10),
    licence: 'The pages are Crown copyright and published under the Open Government Licence v3.0. This file is licensed MIT, like the code.',
    rule:
      'NHS leaflets: the HTML leaflets of the publications in the seven collections of screening information leaflets whose publication has a single English HTML leaflet ' +
      '(audio, sign-language, easy-read and large-print versions aside). Homes for Ukraine: the detailed guides that the search in HOMES_FOR_UKRAINE_SEARCH finds, ' +
      'each beside its editions in other languages. Afghan resettlement: the HTML attachments of the publication, each English one beside the two that follow it. ' +
      'A pair is kept when the translation is in a language that StillSays compares, no change note other than one about translations, formats or titles is dated ' +
      'after the translation first appeared (for the guides, after the translation was last updated), both pages have text, the page is not withdrawn, and the ' +
      'translation is written mainly in the script of its language (simplified characters for Chinese).',
    excluded: Object.fromEntries([...excluded].sort()),
    division: {
      seed: DIVISION_SEED,
      rule:
        "The pairs listed in seenAsked are 'seen'. In each language the other pairs are sorted by id and shuffled with the generator of bench/random.ts, " +
        "seeded with '<seed>/<language code>'; the first half, rounded up, is 'untouched' and the rest is 'planting'.",
      seenAsked: [...SEEN],
      counts: tally(pairs),
      byLanguage: Object.fromEntries(languages.map((lang) => [lang, tally(pairs.filter((pair) => pair.lang === lang))])),
      checksum: divisionChecksum(pairs),
    },
    pairs,
  };
}

/** Fetches the pages that the cache lacks, then checks every kept page and text against the file. */
async function refresh(): Promise<{ checked: number; fetched: number; changed: string[] }> {
  const file = leafletFile();
  let fetched = 0;
  const changed: string[] = [];
  for (const pair of file.pairs) {
    for (const page of [pair.english, pair.translation]) {
      const path = cachePath(page.url);
      if (!existsSync(path)) {
        const { details } = await item(page.url.slice(GOVUK.length));
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, details.body ?? '');
        fetched++;
      }
      try {
        cachedText(page);
      } catch {
        changed.push(page.url);
      }
    }
  }
  const pages = new Set(file.pairs.flatMap(({ english, translation }) => [english.url, translation.url]));
  return { checked: pages.size, fetched, changed: [...new Set(changed)] };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { discover: { type: 'boolean', default: false } } });
  const start = performance.now();
  if (values.discover) {
    if (existsSync(LEAFLETS_FILE)) throw new Error('bench/data/leaflets.json exists, and its division is frozen. Remove it by hand only to start the evaluation of the leaflets afresh.');
    const file = await discover();
    writeFileSync(LEAFLETS_FILE, `${JSON.stringify(file, null, 1)}\n`);
    console.log(`${file.pairs.length} pairs kept, ${requests} requests, ${((performance.now() - start) / 1000).toFixed(0)} s`);
    console.log(`excluded: ${JSON.stringify(file.excluded)}`);
    console.log(`division (seed ${file.division.seed}): ${JSON.stringify(file.division.counts)}; checksum ${file.division.checksum}`);
    const missing = SEEN.filter((id) => !file.pairs.some((pair) => pair.id === id));
    if (missing.length > 0) console.log(`seen pairs not among those kept: ${missing.join(', ')}`);
  } else {
    const { checked, fetched, changed } = await refresh();
    console.log(`${checked} pages checked, ${fetched} fetched, ${requests} requests`);
    if (changed.length > 0) {
      console.log(`changed on GOV.UK since the pairs were frozen, and refused: ${changed.join(', ')}`);
      process.exitCode = 1;
    }
  }
}
