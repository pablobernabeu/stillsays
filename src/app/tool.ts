/** One of the two jobs of the page: two texts go in, and a list of places to look at comes out. */

import type { BackTranslation, Comparison, Finding, LangCode, Mode } from '../engine/types.ts';
import { compareInBackground, troubleOf } from './background-client.ts';
import type { Compared, Source, Trouble } from './background-protocol.ts';
import { el } from './dom.ts';
import { displayOf, type TestResults } from './evidence-data.ts';
import { examplesFor, type Example } from './examples.ts';
import { isTested, languageProblem, WORD_LISTS, type LanguageProblem } from './languages.ts';
import { keep, settle, type Kept } from './marks.ts';
import * as say from './messages.ts';
import { Pane, type PaneContent } from './pane.ts';
import type { CardContext } from './place-card.ts';
import { confirm, isMarked, leavesOut, placesOf, tallyOf, type Review, type Shown } from './places.ts';
import { questionsSheet } from './questions.ts';
import { Results, type Session } from './results.ts';
import { TranslationPanel } from './translation-panel.ts';

interface ToolOptions {
  mode: Mode;
  announce(text: string): void;
  /** Shows the sheet of questions in place of the page. It is built anew each time, from the marks as they are. */
  showSheet(build: () => HTMLElement | undefined): void;
  closeSheet(): void;
  /** Hands both texts to the tool for the other job. */
  moveToOtherMode(original: PaneContent, other: PaneContent): void;
}

const SIDES = ['original', 'other'] as const;

/** The message 'Comparing…' appears only if the wait is long enough to notice. */
const PATIENCE = 250;

type Inputs = Record<say.Side, Source> & { langs: Record<say.Side, LangCode> };

/** Texts that were replaced, with what the user had written about them. */
interface Replaced {
  texts: Record<say.Side, PaneContent>;
  kept: Kept[];
  wasCompared: boolean;
}

export class Tool {
  readonly panel = el('div', { class: 'tool-panel' });
  readonly #options: ToolOptions;
  readonly #panes: Record<say.Side, Pane>;
  readonly #problem = el('div', { class: 'tool-problem', role: 'alert' });
  readonly #compare: HTMLButtonElement;
  readonly #results: Results;
  #translation: TranslationPanel | undefined;
  #evidence: TestResults | undefined;
  #example: Example | undefined;
  /** What was compared last, to tell whether a pane was changed since. */
  #comparedState: unknown[] = [];
  /** Places, marks and notes of the last comparison. They outlive its results, so that the next one can take them over. */
  #kept: Kept[] = [];
  /** English made so far, so that comparing again does not throw it away. */
  #english: { lang: LangCode; texts: Map<string, string> } | undefined;
  /** Goes up with every change, so that a late answer to an old question is dropped. */
  #turn = 0;

  constructor(options: ToolOptions) {
    const { mode, announce } = options;
    this.#options = options;
    const pane = (side: say.Side): Pane => new Pane({ mode, side, announce, onChange: () => this.#changed() });
    this.#panes = { original: pane('original'), other: pane('other') };
    this.#compare = el(
      'button',
      { type: 'button', class: 'button button-main', on: { click: () => void this.compare() } },
      say.compareButton(),
    );
    this.#results = new Results(mode, {
      evidence: () => this.#evidence,
      onQuestions: () => this.#openQuestions(),
      onLooseRemoved: () => this.#remember(),
    });
    const examples = examplesFor(mode).map((example) =>
      el(
        'button',
        { type: 'button', class: 'link-button', on: { click: () => void this.take(example.original, example.other, example) } },
        example.name,
      ),
    );
    this.panel.append(
      el('p', { class: 'tool-hint' }, say.tabHint(mode)),
      el('div', { class: 'panes' }, this.#panes.original.node, this.#panes.other.node),
      el(
        'div',
        { class: 'tool-actions' },
        this.#compare,
        el('p', { class: 'tool-examples' }, say.tryExample(), ...examples.flatMap((button) => [' ', button])),
        el('button', { type: 'button', class: 'link-button tool-clear', on: { click: () => this.#clear() } }, say.clearButton()),
      ),
      this.#problem,
      this.#results.node,
    );
  }

  useEvidence(evidence: TestResults): void {
    this.#evidence = evidence;
    for (const side of SIDES) this.#panes[side].useEvidence(evidence);
  }

  /** True while a closed page would lose a text, a mark or a note of the user's. */
  get holdsWork(): boolean {
    const { original, other } = this.#panes;
    const hasText = !(original.isEmpty && other.isEmpty) && !this.#showsExample();
    return hasText || this.#marks().length > 0;
  }

  /** Keyboard steps through the places. False when there is nothing to step through. */
  step(way: 1 | -1): boolean {
    if (!this.#results.session?.places.length) return false;
    this.#results.step(way);
    return true;
  }

  /** Compares two texts that the user did not put in here: those of an example or of the other tab. */
  async take(original: PaneContent, other: PaneContent, example?: Example): Promise<void> {
    const before = this.#replace();
    this.#fill(original, other);
    this.#example = example;
    await this.compare();
    this.#offerBack(before);
  }

  #fill(original: PaneContent, other: PaneContent): void {
    this.#example = undefined;
    this.#panes.original.set(original);
    this.#panes.other.set(other);
  }

  /** Shows where a file can go while one is dragged over the page. */
  offerDrop(offered: boolean): void {
    for (const side of SIDES) this.#panes[side].node.classList.toggle('is-offered', offered);
  }

  /** For a file that landed beside the two texts. */
  refuseDrop(): void {
    this.#problem.replaceChildren(el('p', {}, say.droppedBeside()));
  }

  #clear(): void {
    const before = this.#replace();
    this.#fill({ text: '' }, { text: '' });
    this.#options.announce(say.cleared());
    this.#offerBack(before);
  }

  /** Takes the user's texts and notes out of the tool, unless there are none or they belong to an example. */
  #replace(): Replaced | undefined {
    const { original, other } = this.#panes;
    this.#remember();
    const isOwn = !(original.isEmpty && other.isEmpty) && !this.#showsExample();
    const replaced = {
      texts: { original: original.content(), other: other.content() },
      kept: this.#kept,
      wasCompared: this.#results.session !== undefined,
    };
    this.#leaveResults();
    this.#kept = [];
    return isOwn ? replaced : undefined;
  }

  /** One wrong press must not cost anybody their texts. */
  #offerBack(before: Replaced | undefined): void {
    if (!before) return;
    const putBack = (): void => {
      this.#leaveResults();
      this.#fill(before.texts.original, before.texts.other);
      this.#kept = before.kept;
      if (before.wasCompared) void this.compare();
      else this.#compare.focus();
    };
    // Added to a message that the new texts may have given, which the user still needs.
    this.#problem.append(
      el('p', {}, say.textsReplaced()),
      el('div', { class: 'tool-problem-actions' }, el('button', { type: 'button', class: 'button', on: { click: putBack } }, say.putBack())),
    );
  }

  #state(): unknown[] {
    return SIDES.flatMap((side) => {
      const { text, file } = this.#panes[side].content();
      return [text, file, this.#panes[side].lang];
    });
  }

  #changed(): void {
    this.#problem.replaceChildren();
    const now = this.#state();
    this.#results.markOutdated(now.some((part, index) => part !== this.#comparedState[index]));
  }

  #leaveResults(): void {
    this.#turn += 1;
    this.#translation?.close();
    this.#translation = undefined;
    this.#results.hide();
  }

  // Marks and notes ----------------------------------------------------------------

  #remember(): void {
    const session = this.#results.session;
    if (!session) return;
    this.#kept = [...keep(session.places, session.reviews, session.context.comparison), ...session.loose];
  }

  #marks(): Kept[] {
    this.#remember();
    return this.#kept.filter(({ review }) => isMarked(review));
  }

  /** Moves everything that is kept to a new comparison, whose list of places is then complete. */
  #settle(session: Session): void {
    const { comparison } = session.context;
    const { places, reviews, loose, dropped } = settle(this.#kept, session.places, comparison);
    const leftOut = leavesOut(comparison, this.#shownAs(session.foreign), places);
    Object.assign(session, { places, reviews, loose, dropped, leftOut });
  }

  // Comparing ---------------------------------------------------------------------

  /** Both texts with their languages, or undefined after saying what is missing. */
  #inputs(acceptAsEnglish: boolean): Inputs | undefined {
    const { mode } = this.#options;
    const { original, other } = this.#panes;
    for (const side of SIDES) this.#panes[side].settle();
    for (const side of SIDES) {
      const pane = this.#panes[side];
      if (!pane.isEmpty) continue;
      pane.showError(say.emptyPane(mode, side), true);
      return undefined;
    }
    const problem = acceptAsEnglish ? undefined : this.#languageProblem();
    if (problem) {
      this.#explain(problem);
      return undefined;
    }
    const lang = (pane: Pane): LangCode => (mode === 'rewrite' ? 'en' : (pane.lang ?? 'en'));
    const langs = { original: lang(original), other: lang(other) };
    return { original: original.source(langs.original), other: other.source(langs.other), langs };
  }

  #languageProblem(): LanguageProblem | undefined {
    const { original, other } = this.#panes;
    const problem = languageProblem(this.#options.mode, { original: original.lang, other: other.lang });
    // A short original may be in the other language, which nobody has said yet.
    return problem?.kind === 'both-english' && original.isAssumed ? { kind: 'unknown', side: 'original' } : problem;
  }

  #explain(problem: LanguageProblem): void {
    const { mode, moveToOtherMode } = this.#options;
    if (problem.kind === 'unknown') {
      this.#panes[problem.side].showError(say.languageProblem(problem, mode));
      this.#panes[problem.side].focusLanguage();
      return;
    }
    const target: Mode = mode === 'translation' ? 'rewrite' : 'translation';
    const move = (): void => moveToOtherMode(this.#panes.original.content(), this.#panes.other.content());
    this.#problem.replaceChildren(
      el('p', {}, say.languageProblem(problem, mode)),
      el(
        'div',
        { class: 'tool-problem-actions' },
        el('button', { type: 'button', class: 'button', on: { click: move } }, say.moveTo(target)),
        problem.kind === 'not-english' &&
          el('button', { type: 'button', class: 'button button-quiet', on: { click: () => void this.compare(true) } }, say.compareAnyway()),
      ),
    );
  }

  async compare(acceptAsEnglish = false): Promise<void> {
    const { mode, announce } = this.#options;
    this.#problem.replaceChildren();
    const inputs = this.#inputs(acceptAsEnglish);
    if (!inputs) return;
    this.#remember();
    this.#leaveResults();
    const turn = this.#turn;
    this.#comparedState = this.#state();
    const waiting = setTimeout(() => {
      this.#compare.textContent = say.comparing();
      this.#compare.setAttribute('aria-disabled', 'true');
      announce(say.comparing());
    }, PATIENCE);
    try {
      const compared = await compareInBackground(inputs.original, inputs.other, { mode });
      let session = this.#session(inputs, compared, undefined);
      const english = this.#knownEnglish(inputs.langs, compared.comparison);
      if (english) session = await this.#withEnglish(inputs, session, english);
      if (turn !== this.#turn) return;
      this.#settle(session);
      this.#offerTranslation(inputs, session, english !== undefined);
      const heading = this.#results.show(session);
      announce(say.resultsReady(tallyOf(session.places, session.leftOut), mode, heading));
    } catch (error) {
      if (turn === this.#turn) this.#showTrouble(troubleOf(error));
    } finally {
      clearTimeout(waiting);
      this.#compare.textContent = say.compareButton();
      this.#compare.removeAttribute('aria-disabled');
    }
  }

  #showTrouble(trouble: Trouble): void {
    if (trouble.kind === 'no-words') this.#panes[trouble.side].showError(say.nothingToRead(), true);
    else if (trouble.kind === 'too-much-text' && trouble.side) this.#panes[trouble.side].showError(say.tooMuchText(), true);
    else {
      const text = trouble.kind === 'too-long' ? say.tooLong(trouble.sentences, trouble.limit) : say.comparisonFailed();
      this.#problem.replaceChildren(el('p', {}, text));
    }
  }

  /** Decides how findings appear in the language that is not English. */
  #shownAs(foreign: LangCode): (finding: Finding) => Shown {
    const evidence = this.#evidence;
    if (!evidence) return () => 'unknown';
    if (!isTested(evidence, foreign)) return () => 'untested';
    return (finding) => displayOf(evidence, foreign, finding) ?? 'untested';
  }

  #session({ langs }: Inputs, { comparison, links }: Compared, english: CardContext['english']): Session {
    const { mode } = this.#options;
    const foreign = langs.original === 'en' ? langs.other : langs.original;
    const session: Session = {
      places: placesOf(comparison, links, this.#shownAs(foreign)),
      foreign,
      reviews: new Map(),
      loose: [],
      dropped: 0,
      leftOut: false,
      example: this.#showsExample() ? this.#example : undefined,
      context: {
        comparison,
        langs,
        english,
        names: say.sideNames(mode, langs),
        review: (key): Review => session.reviews.get(key) ?? { note: '' },
        onReview: (key, review) => {
          session.reviews.set(key, review);
          this.#results.showProgress();
        },
        onShowInDocument: (key) => this.#results.showInDocument(key),
      },
    };
    return session;
  }

  /** False once the user has edited the example, which is then the user's own text. */
  #showsExample(): boolean {
    if (!this.#example) return false;
    const { original, other } = this.#example;
    return this.#panes.original.content().text === original.text && this.#panes.other.content().text === other.text;
  }

  // The translation into English ------------------------------------------------------

  /** The English of every foreign sentence, if an earlier translation had them all. */
  #knownEnglish(langs: Inputs['langs'], comparison: Comparison): BackTranslation | undefined {
    const side = foreignSide(langs);
    const known = this.#english;
    if (side === undefined || known?.lang !== langs[side]) return undefined;
    const sentences = comparison[side].map(({ text }) => known.texts.get(text));
    return sentences.every((sentence) => sentence !== undefined) ? { side, sentences } : undefined;
  }

  /** The same texts compared once more, with the English beside them. */
  async #withEnglish(inputs: Inputs, before: Session, english: BackTranslation): Promise<Session> {
    const { mode } = this.#options;
    const compared = await compareInBackground(inputs.original, inputs.other, { mode, backTranslation: english });
    const session = this.#session(inputs, compared, english);
    session.places = confirm(before.places, session.places, this.#shownAs(session.foreign));
    return session;
  }

  #offerTranslation(inputs: Inputs, session: Session, isDone: boolean): void {
    const host = this.#results.extra;
    host.replaceChildren();
    const { mode, announce } = this.#options;
    if (mode === 'rewrite' || session.context.comparison.warnings.some(({ kind }) => kind === 'identical')) return;
    const { langs, comparison } = session.context;
    const side = foreignSide(langs);
    if (side === undefined) {
      host.append(el('p', { class: 'translation' }, say.neitherEnglish()));
      return;
    }
    const turn = this.#turn;
    const sentences = comparison[side].map(({ text }) => text);
    this.#translation = new TranslationPanel({
      lang: langs[side],
      sentences,
      negatives: this.#negativesGain(langs[side]),
      isDone,
      announce,
      onDone: async (english) => {
        this.#english = { lang: langs[side], texts: new Map(sentences.map((text, index) => [text, english[index] ?? ''])) };
        return this.#refine(inputs, { side, sentences: english }, turn);
      },
    });
    host.append(this.#translation.node);
  }

  #negativesGain(lang: LangCode): say.NegativesGain {
    const byWords = this.#shownAs(lang)({ check: 'negation', basis: 'rules' } as Finding);
    // Where the tests left the word list out, only the translation looks for a lost 'not'.
    if (!WORD_LISTS[lang]?.includes('negation') || byWords === 'off') return 'new';
    return byWords === 'main' ? 'none' : 'firmer';
  }

  /** Refreshes the results in place and says what they are now. */
  async #refine(inputs: Inputs, english: BackTranslation, turn: number): Promise<string> {
    const before = this.#results.session;
    if (!before) return '';
    const session = await this.#withEnglish(inputs, before, english);
    if (turn !== this.#turn) return '';
    const hadMarks = this.#marks().length > 0;
    this.#settle(session);
    session.example = before.example;
    this.#results.refresh(session);
    const news = say.translationDone(session.foreign, tallyOf(session.places, session.leftOut), this.#options.mode);
    return hadMarks ? `${news} ${say.marksKept()}` : news;
  }

  // Questions ---------------------------------------------------------------------------

  #openQuestions(): void {
    this.#options.showSheet(() => {
      const session = this.#results.session;
      return (
        session &&
        questionsSheet({
          places: session.places,
          leftOut: session.leftOut,
          reviews: session.reviews,
          context: session.context,
          files: { original: this.#panes.original.fileName, other: this.#panes.other.fileName },
          date: new Date(),
          onBack: () => this.#options.closeSheet(),
        })
      );
    });
  }

  /** Where the focus goes when the sheet closes. */
  focusQuestions(): void {
    this.#results.node.querySelector<HTMLElement>('.to-questions')?.focus({ preventScroll: true });
  }
}

/** The side that is not in English, or undefined when there is none or both are. */
function foreignSide(langs: Record<say.Side, LangCode>): say.Side | undefined {
  const foreign = SIDES.filter((side) => langs[side] !== 'en');
  return foreign.length === 1 ? foreign[0] : undefined;
}
