/** Everything below the two texts once they were compared. */

import type { LangCode, Warning } from '../engine/types.ts';
import { documentView, type DocumentView } from './document-view.ts';
import { el, focusOn } from './dom.ts';
import type { TestResults } from './evidence-data.ts';
import type { Example } from './examples.ts';
import { hasModel } from './languages.ts';
import { limitsPanel } from './limits-panel.ts';
import type { Kept } from './marks.ts';
import * as say from './messages.ts';
import { placeCard, type CardContext } from './place-card.ts';
import { isDoubtfulNegative, tallyOf, type Place, type Review } from './places.ts';
import { tabs, type Tabs } from './tabs.ts';

export interface Session {
  context: CardContext;
  places: Place[];
  /** Whether the release rule kept a finding out of these places. */
  leftOut: boolean;
  reviews: Map<string, Review>;
  /** Notes whose passage is gone, and the number of bare marks that went with theirs. */
  loose: Kept[];
  dropped: number;
  /** The language that is not English, or 'en' for a rewrite. */
  foreign: LangCode;
  example?: Example | undefined;
}

interface ResultsOptions {
  evidence(): TestResults | undefined;
  onQuestions(): void;
  onLooseRemoved(): void;
}

/** How many planted errors of an example are in the list of main findings. */
function exampleText({ example, places, context, foreign }: Session): string | undefined {
  if (!example) return undefined;
  const listed = (wanted: Example['planted'][number]): boolean =>
    places.some(
      ({ finding, group, original }) =>
        group === 'main' &&
        finding.check === wanted.check &&
        original.some((id) => context.comparison.original[id]?.text.includes(wanted.near)),
    );
  // A copy of the site without the model for this language cannot confirm anything later.
  const later = hasModel(foreign) ? example.planted.filter((planted) => planted.later && !listed(planted)).length : 0;
  const planted = example.planted.length + example.missed.length;
  return say.exampleNote(planted, example.planted.filter(listed).length, later, example.missed);
}

type HintGroup = 'negatives' | 'others';

/** What has the focus, so that a refreshed list can give it back. */
interface FocusMemory {
  key: string;
  control: string;
  selection: [number, number] | undefined;
}

/** A closed or open group of cards that the checks are less sure of. */
function hintGroup(heading: string, explained: string, cards: HTMLElement[], open: boolean): HTMLDetailsElement {
  return el(
    'details',
    { class: 'hints', open },
    el('summary', {}, el('h3', {}, heading)),
    el('p', { class: 'hints-explained' }, explained),
    el('ol', { class: 'places' }, ...cards),
  );
}

const ENDING = 60;

function warningSentence(warning: Warning, { comparison, names }: CardContext): string {
  if (warning.kind !== 'cut-off') return say.warningText(warning, names);
  // The words at which the shorter text stops help to find the place in a file.
  const last = comparison.pairs[warning.lastPair]?.[warning.side].at(-1);
  const text = last === undefined ? '' : (comparison[warning.side][last]?.text ?? '').replace(/[.。।۔]$/u, '');
  return say.warningText(warning, names, text.length > ENDING ? `… ${text.slice(-ENDING).replace(/^\S*\s+/, '')}` : text);
}

export class Results {
  readonly node = el('div', { class: 'results', hidden: true });
  readonly #options: ResultsOptions;
  readonly #heading = el('h2', { class: 'results-heading', tabindex: -1 });
  readonly #detail = el('p', { class: 'results-detail' });
  readonly #example = el('p', { class: 'results-example' });
  readonly #warnings = el('div', { class: 'results-warnings' });
  readonly #outdated = el('p', { class: 'results-outdated', role: 'status' });
  readonly #extra = el('div', { class: 'results-extra' });
  readonly #loose = el('div');
  readonly #position = el('span', { class: 'position' });
  readonly #marked = el('span', { class: 'marked' });
  readonly #list = el('div', { class: 'place-list' });
  readonly #document = el('div', { class: 'whole' });
  readonly #limits = el('div');
  readonly #views: Tabs;
  readonly #bar: HTMLElement;
  #session: Session | undefined;
  #cards = new Map<string, HTMLElement>();
  #text: DocumentView | undefined;
  #hints = new Map<HintGroup, HTMLDetailsElement>();
  #current: string | undefined;

  constructor(mode: string, options: ResultsOptions) {
    this.#options = options;
    this.#views = tabs(
      say.resultViews(),
      [
        { id: `${mode}-list`, label: say.listView(), panel: this.#list },
        { id: `${mode}-document`, label: say.documentView(), panel: this.#document },
      ],
      () => this.showProgress(),
    );
    const step = (way: 1 | -1, label: string): HTMLButtonElement =>
      el('button', { type: 'button', class: 'button button-quiet step', title: say.keysHint(), on: { click: () => this.step(way) } }, label);
    this.#bar = el(
      'div',
      { class: 'results-bar' },
      this.#views.node,
      el('div', { class: 'steps' }, step(-1, say.previousPlace()), this.#position, step(1, say.nextPlace())),
      this.#marked,
      el('button', { type: 'button', class: 'button to-questions', on: { click: () => options.onQuestions() } }, say.questionsTitle(mode === 'rewrite' ? 'rewrite' : 'translation')),
    );
    this.node.append(
      el('header', { class: 'results-head' }, this.#heading, this.#warnings, this.#detail, this.#outdated, this.#example),
      this.#extra,
      this.#loose,
      this.#bar,
      this.#list,
      this.#document,
      this.#limits,
    );
  }

  get session(): Session | undefined {
    return this.#session;
  }

  /** The place for the optional translation, between the summary and the list. */
  get extra(): HTMLElement {
    return this.#extra;
  }

  /** The list describes the texts as they were compared, so it says when they are no longer the same. */
  markOutdated(outdated: boolean): void {
    this.#outdated.textContent = outdated && this.#session ? say.outdated() : '';
  }

  hide(): void {
    this.node.hidden = true;
    this.#session = undefined;
  }

  /** Shows a new comparison and returns its heading. */
  show(session: Session): string {
    this.node.hidden = false;
    this.#current = undefined;
    this.#hints.clear();
    this.markOutdated(false);
    this.#render(session);
    this.#views.select(`${session.context.names.mode}-${session.places.length > 0 ? 'list' : 'document'}`);
    this.showProgress();
    focusOn(this.#heading);
    return this.#heading.textContent ?? '';
  }

  /** The same results after the translation into English. Focus and open groups stay as they were. */
  refresh(session: Session): void {
    const memory = this.#focused();
    const wasOpen = [...this.#hints].map(([name, { open }]) => ({ name, open }));
    const wasEmpty = this.#session?.places.length === 0;
    this.#render(session);
    const isEmpty = session.places.length === 0;
    // Without places, the bar with the two views is hidden, so the page chooses the one that has something to show.
    if (isEmpty || wasEmpty) {
      this.#views.select(`${session.context.names.mode}-${isEmpty ? 'document' : 'list'}`);
      this.showProgress();
    }
    for (const { name, open } of wasOpen) this.#hints.get(name)?.toggleAttribute('open', open);
    if (memory) this.#giveBack(memory);
  }

  #render(session: Session): void {
    this.#session = session;
    const { context, places, leftOut, foreign } = session;
    const { names, comparison } = context;
    const counts = tallyOf(places, leftOut);
    const { mode } = names;
    const instead = comparison.warnings.map(say.warningHeading).find((text) => text !== undefined);
    this.#heading.textContent = instead ?? say.summary(counts, mode);
    this.#heading.classList.toggle('is-sentence', instead !== undefined || places.length === 0);
    this.#detail.textContent = instead === undefined ? say.summaryDetail(counts, mode) : leftOut ? say.leftOutHere(mode) : '';
    this.#warnings.replaceChildren(...comparison.warnings.map((warning) => el('p', {}, warningSentence(warning, context))));
    const note = exampleText(session);
    this.#example.textContent = note ?? '';
    this.#example.hidden = note === undefined;
    this.#bar.hidden = places.length === 0;
    this.#showLoose(session);

    this.#cards = new Map(places.map((place, index) => [place.key, placeCard(place, index + 1, context)]));
    const cards = (wanted: (place: Place) => boolean): HTMLElement[] =>
      places.filter(wanted).map(({ key }) => this.#cards.get(key)!);
    const main = cards(({ group }) => group === 'main');
    const negatives = cards(isDoubtfulNegative);
    const others = cards((place) => place.group === 'hint' && !isDoubtfulNegative(place));
    this.#hints.clear();
    if (negatives.length > 0) {
      // Always open at first. A lost 'not' must not depend on somebody opening a group.
      this.#hints.set('negatives', hintGroup(say.negativesHeading(negatives.length), say.negativesExplained(), negatives, true));
    }
    if (others.length > 0) {
      const heading = say.hintsHeading(others.length, negatives.length > 0);
      this.#hints.set('others', hintGroup(heading, say.hintsExplained(), others, main.length + negatives.length === 0));
    }
    for (const group of this.#hints.values()) group.addEventListener('toggle', () => this.showProgress());
    this.#list.replaceChildren(...(main.length > 0 ? [el('ol', { class: 'places' }, ...main)] : []), ...this.#hints.values());
    this.#text = documentView(places, context, (key) => this.openInList(key));
    this.#document.replaceChildren(this.#text.node);
    this.#limits.replaceChildren(
      limitsPanel({ mode, lang: foreign, checks: comparison.checks, evidence: this.#options.evidence() }),
    );
    this.showProgress();
  }

  /** Notes that the new comparison has no place for. They are the user's own writing, so only the user removes them. */
  #showLoose(session: Session): void {
    const { loose, dropped, context } = session;
    const remove = (): void => {
      session.loose = [];
      this.#options.onLooseRemoved();
      this.#showLoose(session);
      focusOn(this.#heading);
    };
    const id = `loose-${context.names.mode}`;
    this.#loose.replaceChildren(
      ...(dropped > 0 ? [el('p', { class: 'loose-dropped' }, say.marksDropped(dropped))] : []),
      ...(loose.length === 0
        ? []
        : [
            el(
              'section',
              { class: 'loose', 'aria-labelledby': id },
              el('h3', { id }, say.looseHeading()),
              el('p', {}, say.looseExplained()),
              el(
                'ul',
                {},
                ...loose.map(({ place, review }) =>
                  el('li', {}, el('p', { class: 'loose-note' }, review.note), el('p', { class: 'loose-about' }, say.findingSentence(place.finding, context.names))),
                ),
              ),
              el('button', { type: 'button', class: 'link-button', on: { click: remove } }, say.removeLoose()),
            ),
          ]),
    );
  }

  // Moving about --------------------------------------------------------------------

  /** Places that the user can step through: a group of hints counts only while it is open. */
  #steps(): string[] {
    const places = this.#session?.places ?? [];
    if (this.#views.selected.endsWith('-document')) return places.map(({ key }) => key);
    const isOpen = (place: Place): boolean =>
      place.group === 'main' || this.#hints.get(isDoubtfulNegative(place) ? 'negatives' : 'others')?.open === true;
    return places.filter(isOpen).map(({ key }) => key);
  }

  /** Where the user is and how many places have a mark. Both count what the two buttons lead to. */
  showProgress(): void {
    const steps = this.#steps();
    const marked = steps.filter((key) => this.#session?.reviews.get(key)?.verdict !== undefined);
    this.#position.textContent = say.placePosition(this.#current ? steps.indexOf(this.#current) + 1 : 0, steps.length);
    this.#marked.textContent = say.reviewed(marked.length, steps.length);
  }

  step(way: 1 | -1): void {
    const steps = this.#steps();
    if (steps.length === 0) return;
    const at = this.#current === undefined ? -1 : steps.indexOf(this.#current);
    const next = at < 0 ? (way === 1 ? 0 : steps.length - 1) : (at + way + steps.length) % steps.length;
    if (this.#views.selected.endsWith('-document')) this.showInDocument(steps[next]!);
    else this.openInList(steps[next]!);
  }

  openInList(key: string): void {
    const card = this.#cards.get(key);
    const mode = this.#session?.context.names.mode;
    if (!card || !mode) return;
    this.#views.select(`${mode}-list`);
    card.closest('details')?.setAttribute('open', '');
    this.#setCurrent(key);
    focusOn(card.querySelector<HTMLElement>('.place-sentence') ?? card);
    card.scrollIntoView({ block: 'start' });
  }

  showInDocument(key: string): void {
    const mode = this.#session?.context.names.mode;
    if (!mode) return;
    this.#views.select(`${mode}-document`);
    this.#setCurrent(key);
    const button = this.#text?.buttonOf(key);
    if (button) focusOn(button, { block: 'center' });
  }

  #setCurrent(key: string): void {
    this.#current = key;
    for (const [other, card] of this.#cards) card.classList.toggle('is-current', other === key);
    this.#document.querySelector('.is-current')?.classList.remove('is-current');
    this.#text?.buttonOf(key)?.closest('tr')?.classList.add('is-current');
    this.showProgress();
  }

  #focused(): FocusMemory | undefined {
    const active = document.activeElement;
    const key = active?.closest<HTMLElement>('.place')?.dataset['key'];
    if (!active || key === undefined) return undefined;
    const selection: FocusMemory['selection'] =
      active instanceof HTMLTextAreaElement ? [active.selectionStart, active.selectionEnd] : undefined;
    return { key, control: (active as HTMLElement).dataset['control'] ?? '', selection };
  }

  #giveBack({ key, control, selection }: FocusMemory): void {
    const card = this.#cards.get(key);
    const target = card?.querySelector<HTMLElement>(control ? `[data-control="${control}"]` : '.place-sentence');
    if (!target) return;
    target.focus({ preventScroll: true });
    if (selection && target instanceof HTMLTextAreaElement) target.setSelectionRange(...selection);
  }
}
