/**
 * The figures on the evidence page: a table that compares languages, one for
 * each language, what the main findings on correct text pointed to, and the
 * test beside a chatbot. Rows from texts read once, after the rules were
 * fixed, stand apart from rows from texts that had been read before.
 */

import type { EvidenceRow, LangCode } from '../engine/types.ts';
import { el, need, svg, type Child } from './dom.ts';
import {
  displayOf, judgedMain, loadEvidence, SMALL_TEST, tally, wilson,
  type ChatbotComparison, type IntactEntry, type TestResults, type TestRow, type Use,
} from './evidence-data.ts';
import * as say from './messages.ts';

/** In the address, for the rewrite mode, which has one language only. */
const REWRITE = 'rewrite';

const groupKey = (row: EvidenceRow): string => `${row.error}|${row.basis}`;

/** Order of the table: what most people ask about comes first. */
const CHECKS = ['number', 'date', 'time', 'link', 'negation', 'obligation', 'passage'];

const isAdded = ({ error }: EvidenceRow): number => Number(error.includes('added'));

/** Within a check, what was lost comes before what was added. */
const byCheck = (a: EvidenceRow, b: EvidenceRow): number =>
  a.basis.localeCompare(b.basis) * -1 ||
  CHECKS.indexOf(a.check) - CHECKS.indexOf(b.check) ||
  isAdded(a) - isAdded(b) ||
  a.error.localeCompare(b.error);

const USE_ORDER: readonly (Use | undefined)[] = ['untouched', 'second use', 'first use', undefined];

/** The texts of a row and how often they had been read. Files without uses give one group. */
const sourceOf = ({ corpus, use }: TestRow): string => (use ? `${use}|${corpus}` : '');

/** Sources in the order of the page: untouched texts first, then in the order of the file. */
function sourcesIn(rows: TestRow[]): string[] {
  const first = new Map<string, TestRow>();
  for (const row of rows) if (!first.has(sourceOf(row))) first.set(sourceOf(row), row);
  return [...first].sort(([, a], [, b]) => USE_ORDER.indexOf(a.use) - USE_ORDER.indexOf(b.use)).map(([source]) => source);
}

const sourceHeading = (row: TestRow): string | undefined => (row.use ? say.sourceHeading(row.corpus, row.use) : undefined);

const WIDTH = 200;
const INSET = 5;

/** A dot for the share that was caught, and a line for its interval, on a scale from 0 to 100%. */
function dotAndInterval(share: number, low: number, high: number): SVGSVGElement {
  const x = (value: number): string => (INSET + value * (WIDTH - 2 * INSET)).toFixed(1);
  return svg(
    'svg',
    { class: 'dot-mark', viewBox: `0 0 ${WIDTH} 16`, width: WIDTH, height: 16, 'aria-hidden': 'true', focusable: 'false' },
    svg('path', { class: 'dot-scale', d: `M${x(0)} 8H${x(1)}M${x(0)} 5V11M${x(0.5)} 5V11M${x(1)} 5V11` }),
    svg('path', { class: 'dot-interval', d: `M${x(low)} 8H${x(high)}M${x(low)} 4.5V11.5M${x(high)} 4.5V11.5` }),
    svg('circle', { class: 'dot', cx: x(share), cy: 8, r: 3.5 }),
  );
}

type Figure = Exclude<say.EvidenceColumn, 'error' | 'language'>;
const FIGURES: Figure[] = ['caught', 'interval', 'main', 'missed', 'tested', 'falseFlags', 'falseMain', 'shown'];

const columnClass = (column: Figure): string | undefined =>
  column === 'shown' ? undefined : column === 'caught' ? 'figure caught' : 'figure';

/** What stands in each column for one kind of planted error. */
function cellsOf(row: EvidenceRow, evidence: TestResults): Record<Figure, Child[]> {
  const { planted, caught } = row;
  const share = planted === 0 ? 0 : caught / planted;
  const interval = wilson(caught, planted);
  const { falseFlags, falseMain, caughtMain } = tally([row], evidence);
  // A check can earn main findings and still never give one for a certain error.
  const display = displayOf(evidence, row.lang, row);
  return {
    caught: [el('span', {}, say.percentage(share)), dotAndInterval(share, interval.low, interval.high)],
    interval: [say.intervalText(interval)],
    main: [planted > 0 && say.percentage(caughtMain / planted)],
    missed: [(planted - caught).toLocaleString('en-GB')],
    tested: [
      planted.toLocaleString('en-GB'),
      planted < SMALL_TEST && el('span', { class: 'small-test' }, ` ${say.smallTest()}`),
    ],
    falseFlags: [falseFlags?.toFixed(1)],
    falseMain: [falseMain?.toFixed(1)],
    shown: [caught === 0 ? say.notFoundThisWay() : say.shownAs(display === 'main' && caughtMain === 0 ? 'hint' : display)],
  };
}

async function copyCells(table: HTMLTableElement, status: HTMLElement): Promise<void> {
  const text = [...table.rows]
    .map((row) => [...row.cells].map((cell) => cell.textContent?.trim().replace(/\s+/g, ' ') ?? '').join('\t'))
    .join('\n');
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = say.tableCopied();
  } catch {
    status.textContent = say.tableCopyFailed();
  }
}

/**
 * On a phone each row becomes a block with its labels beside the figures
 * (css/site.css). Browsers stop treating such blocks as a table, so the roles
 * are written out, which changes nothing elsewhere.
 */
function figuresTable(
  rows: TestRow[],
  evidence: TestResults,
  options: { caption: string; first: 'error' | 'language' },
): HTMLElement {
  const label = (column: say.EvidenceColumn): string => say.evidenceColumn(column, evidence.releaseRule.sentences);
  const corpora = new Set(rows.map(({ corpus }) => corpus));
  const caption = corpora.size === 1 ? say.captionCorpus(options.caption, rows[0]!.corpus) : options.caption;
  const lineOf = (row: TestRow, named: boolean): HTMLTableRowElement => {
    const name = options.first === 'error' ? say.plantedError(row.error) : say.languageName(row.lang);
    const cells = cellsOf(row, evidence);
    return el(
      'tr',
      { role: 'row' },
      el('th', { scope: 'row', role: 'rowheader' }, name, named && el('span', { class: 'corpus' }, ` ${row.corpus}`)),
      ...FIGURES.map((column) => el('td', { role: 'cell', class: columnClass(column), 'data-label': label(column) }, ...cells[column])),
    );
  };
  // Rows stand in groups by their texts, and a translation, read in up to two ways, also by the way it was read.
  const layered = options.first === 'error' && rows[0]!.mode === 'translation';
  const groups = sourcesIn(rows).flatMap((source) => {
    const same = rows.filter((row) => sourceOf(row) === source);
    return (layered ? [...new Set(same.map(({ basis }) => basis))] : [undefined]).map((basis) =>
      same.filter((row) => basis === undefined || row.basis === basis),
    );
  });
  const bodies = groups.map((group) => {
    const [first] = group;
    const heading = [first && sourceHeading(first), layered && first && say.basisHeading(first.basis)].filter(Boolean).join('. ');
    const named = new Set(group.map(({ corpus }) => corpus)).size > 1;
    return el(
      'tbody',
      { role: 'rowgroup' },
      heading !== '' &&
        el(
          'tr',
          { class: 'group', role: 'row' },
          el('th', { scope: 'rowgroup', role: 'rowheader', colspan: FIGURES.length + 1 }, heading),
        ),
      ...group.map((row) => lineOf(row, named)),
    );
  });
  const heads = [
    el('th', { scope: 'col', role: 'columnheader' }, label(options.first)),
    ...FIGURES.map((column) => el('th', { scope: 'col', role: 'columnheader', class: columnClass(column) }, label(column))),
  ];
  const table = el(
    'table',
    { class: 'figures', role: 'table' },
    el('caption', {}, el('span', {}, caption)),
    el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' }, ...heads)),
    ...bodies,
  );
  return withTools(table, options.caption);
}

/** A table that scrolls on its own and can be copied for a spreadsheet. */
function withTools(table: HTMLTableElement, name: string): HTMLElement {
  const status = el('span', { role: 'status', class: 'copy-status' });
  return el(
    'div',
    { class: 'figures-block' },
    el('div', { class: 'figures-scroll', tabindex: 0, role: 'region', 'aria-label': name }, table),
    el(
      'p',
      { class: 'figures-tools' },
      el('button', { type: 'button', class: 'link-button', on: { click: () => void copyCells(table, status) } }, say.copyTable()),
      ' ',
      status,
    ),
  );
}

type VerdictKey = 'none' | 'harmless' | 'real' | 'unsure';
const VERDICT_COLUMNS: VerdictKey[] = ['none', 'harmless', 'real', 'unsure'];

/**
 * What the judge said of the main findings on correct text. Entries are
 * pooled by texts, check and layer, and only languages that show the check
 * as main enter, since elsewhere its findings are hints.
 */
function verdictsTable(entries: IntactEntry[], evidence: TestResults, caption: string): HTMLElement | undefined {
  const groups = new Map<string, IntactEntry[]>();
  for (const entry of entries.filter(({ verdicts }) => verdicts)) {
    const name = [entry.corpus, entry.use, entry.check, entry.basis].join('|');
    groups.set(name, [...(groups.get(name) ?? []), entry]);
  }
  const { sentences: per } = evidence.releaseRule;
  const label = (column: say.VerdictColumn): string => say.verdictColumn(column, per);
  const cell = (column: say.VerdictColumn, text: string, figure = true): HTMLElement =>
    el('td', { role: 'cell', class: figure ? 'figure' : undefined, 'data-label': label(column) }, text);
  const rows = [...groups.values()].flatMap((group) => {
    const shown = group.filter((entry) => displayOf(evidence, entry.lang, entry) === 'main');
    const counts = judgedMain(shown, evidence);
    if (!counts || shown.length === 0) return [];
    const sentences = shown.reduce((sum, entry) => sum + entry.sentences, 0);
    const found = counts.real + counts.harmless + counts.false + counts.unsure + counts.unjudged;
    const { mode, check, basis, corpus, use } = group[0]!;
    const values: Record<VerdictKey, number> = { none: counts.false, harmless: counts.harmless, real: counts.real, unsure: counts.unsure };
    return [
      el(
        'tr',
        { role: 'row' },
        el('th', { scope: 'row', role: 'rowheader' }, mode === 'rewrite' ? say.checkName(check) : say.checkAndLayer(check, basis)),
        cell('texts', use ? say.sourceHeading(corpus, use) : corpus, false),
        cell('sentences', sentences.toLocaleString('en-GB')),
        cell('rate', ((found / sentences) * per).toFixed(2)),
        ...VERDICT_COLUMNS.map((key) => cell(key, String(values[key]))),
      ),
    ];
  });
  if (rows.length === 0) return undefined;
  const table = el(
    'table',
    { class: 'figures verdicts', role: 'table' },
    el('caption', {}, el('span', {}, caption)),
    el(
      'thead',
      { role: 'rowgroup' },
      el(
        'tr',
        { role: 'row' },
        ...(['check', 'texts', 'sentences', 'rate', ...VERDICT_COLUMNS] as const).map((column) =>
          el('th', { scope: 'col', role: 'columnheader' }, label(column)),
        ),
      ),
    ),
    el('tbody', { role: 'rowgroup' }, ...rows),
  );
  return withTools(table, caption);
}

const nameOf = (wanted: string): string => (wanted === REWRITE ? say.rewritesOption() : say.languageName(wanted));

/** The tables for one language. Nothing is shown until one is chosen. */
function showLanguage(evidence: TestResults, wanted: string): void {
  const place = need('#by-language');
  if (wanted === '') return place.replaceChildren();
  const ofLanguage = ({ mode, lang }: { mode: string; lang: string }): boolean =>
    wanted === REWRITE ? mode === 'rewrite' : mode === 'translation' && lang === wanted;
  const rows = evidence.rows.filter(ofLanguage).sort(byCheck);
  const verdicts = verdictsTable((evidence.intact ?? []).filter(ofLanguage), evidence, say.verdictsCaption(nameOf(wanted)));
  place.replaceChildren(
    rows.length === 0
      ? el('p', { class: 'notice' }, say.evidenceNoLanguage(nameOf(wanted)))
      : figuresTable(rows, evidence, { caption: say.oneLanguageCaption(nameOf(wanted)), first: 'error' }),
    ...(verdicts ? [verdicts] : []),
  );
}

function showError(evidence: TestResults, wanted: string): void {
  const share = ({ caught, planted }: EvidenceRow): number => (planted === 0 ? 0 : caught / planted);
  const rows = evidence.rows.filter((row) => row.mode === 'translation' && groupKey(row) === wanted);
  const order = sourcesIn(rows);
  rows.sort(
    (a, b) =>
      order.indexOf(sourceOf(a)) - order.indexOf(sourceOf(b)) ||
      share(b) - share(a) ||
      say.languageName(a.lang).localeCompare(say.languageName(b.lang)),
  );
  const [first] = rows;
  if (!first) return;
  need('#by-error').replaceChildren(
    figuresTable(rows, evidence, { caption: say.errorCaption(first.error, first.basis), first: 'language' }),
  );
}

function fillLanguages(select: HTMLSelectElement, evidence: TestResults): void {
  const codes = [...new Set<LangCode>(evidence.rows.filter(({ mode }) => mode === 'translation').map(({ lang }) => lang))];
  const named = codes.map((lang) => ({ lang, name: say.languageName(lang) })).sort((a, b) => a.name.localeCompare(b.name));
  const options = named.map(({ lang, name }) => el('option', { value: lang }, name));
  if (evidence.rows.some(({ mode }) => mode === 'rewrite')) options.push(el('option', { value: REWRITE }, say.rewritesOption()));
  select.replaceChildren(el('option', { value: '' }, say.chooseFigures()), ...options);
}

function fillErrors(select: HTMLSelectElement, evidence: TestResults): void {
  const kinds = new Map(
    evidence.rows
      .filter(({ mode }) => mode === 'translation')
      .sort(byCheck)
      .map((row): [string, EvidenceRow] => [groupKey(row), row]),
  );
  select.replaceChildren(
    ...[...kinds].map(([key, row]) => el('option', { value: key }, say.errorCaption(row.error, row.basis))),
  );
  // Lost negatives are the hardest case, so the comparison opens with them.
  const hardest = [...kinds].find(([, row]) => row.check === 'negation');
  if (hardest) select.value = hardest[0];
}

/** The shares that readers are most likely to take for more than they are, with and without the hints. */
function hintsCounted(evidence: TestResults): string {
  const untouched = evidence.rows.some(({ use }) => use === 'untouched');
  const shares = (['translation', 'rewrite'] as const).flatMap((mode) =>
    (mode === 'translation' ? ['negation-removed'] : ['sentence-dropped', 'paragraph-dropped']).map((error) => {
      // Without its English a translation has the fewest checks, which is the case to judge by.
      const rows = evidence.rows.filter(
        (row) => row.mode === mode && row.error === error && row.basis === 'rules' && (!untouched || row.use === 'untouched'),
      );
      return { mode, error, ...tally(rows, evidence) };
    }),
  );
  return say.hintsCounted(shares.filter(({ planted }) => planted > 0), untouched);
}

/** Both systems on the same pairs of texts. */
function besideChatbot(comparison: ChatbotComparison): HTMLElement[] {
  const { withError, intact, results } = comparison;
  const columns = say.blindColumns(withError, intact);
  const date = new Date(comparison.date);
  return [
    el('p', {}, say.blindTest(comparison, Number.isNaN(date.valueOf()) ? undefined : date)),
    el(
      'table',
      { class: 'blind-results' },
      el('thead', {}, el('tr', {}, ...columns.map((name) => el('th', { scope: 'col' }, name)))),
      el(
        'tbody',
        {},
        ...results.map(({ by, caught, intactFlagged, otherPlaces, note }) =>
          el(
            'tr',
            {},
            el('th', { scope: 'row' }, say.blindSystem(by, note)),
            ...[caught, intactFlagged, otherPlaces].map((value) => el('td', {}, String(value))),
          ),
        ),
      ),
    ),
    ...(results.some(({ note }) => note === 'second use') ? [el('p', {}, say.blindNote())] : []),
  ];
}

export async function startEvidencePage(): Promise<void> {
  const notice = need('#evidence-notice');
  const read = await loadEvidence();
  if (!read || read.evidence.rows.length === 0) {
    notice.textContent = read ? say.evidenceEmpty() : say.evidenceMissing();
    notice.hidden = false;
    return;
  }
  const { evidence, dropped } = read;
  if (dropped > 0) {
    notice.textContent = say.evidencePartial(dropped);
    notice.hidden = false;
  }
  const made = new Date(evidence.generated);
  need('#evidence-made').textContent = say.evidenceMade(Number.isNaN(made.valueOf()) ? undefined : made, evidence.engineVersion);
  need('#hints-counted').textContent = hintsCounted(evidence);

  const error = need<HTMLSelectElement>('#error');
  fillErrors(error, evidence);
  showError(evidence, error.value);
  const status = need('#figures-status');
  error.addEventListener('change', () => {
    showError(evidence, error.value);
    status.textContent = say.figuresShown(error.selectedOptions[0]?.text ?? '');
  });

  const language = need<HTMLSelectElement>('#language');
  fillLanguages(language, evidence);
  const fromAddress = (): void => {
    const wanted = decodeURIComponent(location.hash.slice(1));
    const part = document.getElementById(wanted);
    // The figures were hidden when the browser looked for this part of the page.
    if (part) part.scrollIntoView();
    if (wanted === '' || part) return;
    const known = [...language.options].some(({ value }) => value === wanted);
    // Otherwise the menu would name one language and the text below it another.
    language.value = known ? wanted : '';
    showLanguage(evidence, wanted);
    need('#one-language').scrollIntoView();
  };
  language.addEventListener('change', () => {
    showLanguage(evidence, language.value);
    status.textContent = language.value === '' ? '' : say.figuresShown(nameOf(language.value));
  });

  const pooled = verdictsTable(evidence.intact ?? [], evidence, say.verdictsPooledCaption());
  if (pooled) {
    need('#verdicts-judge').textContent = say.verdictsJudge(evidence.judge);
    need('#verdicts-table').replaceChildren(pooled);
    need('#verdicts').hidden = false;
  }

  if (evidence.chatbotComparison) {
    need('#chatbot-results').replaceChildren(...besideChatbot(evidence.chatbotComparison));
    need('#beside-chatbot').hidden = false;
  }
  need('#evidence-figures').hidden = false;
  fromAddress();
  addEventListener('hashchange', fromAddress);
}
