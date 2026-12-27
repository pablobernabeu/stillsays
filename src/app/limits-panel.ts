/** 'Errors that these checks miss', which stands below every result, also when nothing was found. */

import type { CheckRun, EvidenceRow, LangCode, Mode } from '../engine/types.ts';
import { el } from './dom.ts';
import { displayOf, intactFor, judgedMain, rowsFor, tally, type TestResults, type TestRow } from './evidence-data.ts';
import { hasModel, isTested, readsLimits, readsMultipliers } from './languages.ts';
import * as say from './messages.ts';

interface LimitsInput {
  mode: Mode;
  /** The language that is not English, or 'en' for a rewrite. */
  lang: LangCode;
  checks: CheckRun[];
  evidence: TestResults | undefined;
}

type Ran = CheckRun & { basis: NonNullable<CheckRun['basis']> };

const didRun = (run: CheckRun): run is Ran => run.ran && run.basis !== undefined;

/** Negatives first, because they are missed often and matter most. */
const GROUPS: say.ErrorGroup[] = [
  'negation', 'sentence', 'paragraph', 'obligation', 'added-negation', 'added-passage', 'number', 'date', 'time', 'link',
];

function groupOf({ check, error }: EvidenceRow): say.ErrorGroup {
  const added = error.includes('added');
  if (check === 'negation') return added ? 'added-negation' : 'negation';
  if (check === 'passage') return added ? 'added-passage' : error.includes('paragraph') ? 'paragraph' : 'sentence';
  return check;
}

/** What the tests say about the checks that ran, with the kind of error that matters most on top. */
function measured({ mode, lang, checks, evidence }: LimitsInput): HTMLElement[] {
  const line = (text: string): HTMLElement => el('p', {}, text);
  if (!evidence) return [line(say.noEvidence())];
  if (!isTested(evidence, lang)) return [line(say.neverTested(lang))];
  const shown = checks.filter(didRun).filter(({ check, basis }) => displayOf(evidence, lang, { check, basis }) !== 'off');
  const rowsOf = ({ check, basis }: Ran): TestRow[] => rowsFor(evidence, { mode, lang, check, basis });

  const rows = shown.flatMap(rowsOf);
  // Without the English, single sentences are not compared at all. The other column says so.
  const single = shown.some(({ check, basis }) => check === 'passage' && basis === 'rules') && mode === 'translation';
  const groups = GROUPS.filter((group) => !single || (group !== 'sentence' && group !== 'added-passage'));
  const results = groups.map((group) => ({ group, ...tally(rows.filter((row) => groupOf(row) === group), evidence) }));
  const [first, ...others] = results.filter(({ planted }) => planted > 0);
  const missed = others.filter(({ planted, caught }) => caught < planted);
  const allCaught = others.filter(({ planted, caught }) => caught === planted);
  const untested = shown.filter((run) => rowsOf(run).length === 0).map(({ check }) => check);
  const missing = (['negation', 'number'] as const).filter((check) => untested.includes(check));
  if (!first) return missing.map((check) => line(say.notTested(check, lang, mode)));

  // A check without a count makes the sum unknown, not smaller.
  const flags = shown.map((run) => tally(rowsOf(run), evidence)).filter(({ planted }) => planted > 0);
  const sum = (counts: (number | undefined)[]): number | undefined =>
    counts.reduce((total, count) => (total === undefined || count === undefined ? undefined : total + count), 0);
  const falseFlags = sum(flags.map((found) => found.falseFlags));
  const falseMain = sum(flags.map((found) => found.falseMain));
  const judged = judgedMain(shown.flatMap(({ check, basis }) => intactFor(evidence, { mode, lang, check, basis })), evidence);
  const verdicts = judged && falseMain !== undefined ? say.judgedFlags(judged, evidence.judge) : '';
  const source = say.testedOn([...new Map(rows.map(({ corpus, use }) => [corpus, { corpus, use }])).values()]);
  return [
    line(say.missedInTests(first.group, lang, mode, first)),
    ...(missed.length > 0
      ? [line(say.alsoMissed()), bullets(missed.map((result) => say.missedShare(result.group, result)))]
      : []),
    ...(allCaught.length > 0 ? [line(say.missedNone(allCaught))] : []),
    ...missing.map((check) => line(say.notTested(check, lang, mode))),
    ...(falseFlags === undefined ? [] : [line(say.falseFlagsInTests(falseFlags, falseMain, evidence.releaseRule.sentences))]),
    ...[verdicts, source].filter((text) => text !== '').map(line),
  ];
}

function unchecked({ mode, lang, checks, evidence }: LimitsInput): string[] {
  const off = checks.filter(didRun).flatMap(({ check, basis }): string[] => {
    if (displayOf(evidence, lang, { check, basis }) === 'off') return [say.checkSwitchedOff(check, lang)];
    // The English version leaves in doubt what only the word list found, which then counts as the list did in the tests.
    if (check === 'negation' && basis === 'back-translation' && displayOf(evidence, lang, { check, basis: 'rules' }) === 'off') return [say.wordListSwitchedOff(lang)];
    const hints = displayOf(evidence, lang, { check, basis, strength: 'weak' });
    return hints === 'off' ? [say.hintsSwitchedOff(check, lang, mode)] : [];
  });
  const passages = checks.find(({ check }) => check === 'passage');
  const byLayout = mode === 'translation' && passages?.ran && passages.basis === 'rules';
  return [
    ...checks.filter(({ ran }) => !ran).map((run) => say.notRun(run, lang, hasModel(lang))),
    ...off,
    ...(byLayout ? [say.onlyWholeParagraphs()] : []),
    ...say.neverChecked(mode, lang, { limits: readsLimits(lang), multipliers: readsMultipliers(lang) }),
  ];
}

const bullets = (lines: string[]): HTMLElement => el('ul', {}, ...lines.map((line) => el('li', {}, line)));

export function limitsPanel(input: LimitsInput): HTMLElement {
  const { mode, lang, evidence } = input;
  const id = `limits-${mode}`;
  const rewrite = mode === 'rewrite';
  return el(
    'section',
    { class: 'limits', 'aria-labelledby': id },
    el('h2', { id }, say.limitsHeading()),
    el(
      'div',
      { class: 'limits-parts' },
      el(
        'div',
        {},
        el('h3', {}, say.missedHeading()),
        ...measured(input),
        // In a new tab, because the texts would be gone from this one.
        isTested(evidence, lang) &&
          el(
            'p',
            {},
            el('a', { href: `evidence.html#${rewrite ? 'rewrite' : lang}`, target: '_blank' }, say.allFigures(lang, mode)),
            ` ${say.inNewTab()}`,
          ),
      ),
      el('div', {}, el('h3', {}, say.notCheckedHeading()), bullets(unchecked(input))),
    ),
    el(
      'div',
      { class: 'limits-translator' },
      el('h3', {}, rewrite ? say.expertHeading() : say.translatorHeading()),
      el('p', {}, rewrite ? say.expertNeeded() : say.translatorNeeded()),
    ),
  );
}
