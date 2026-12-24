/** One place to look at: what differs, both passages, a question, and the user's view of it. */

import type { Comparison, LangCode, Segment, Span } from '../engine/types.ts';
import { el, unsaved } from './dom.ts';
import * as say from './messages.ts';
import { cellsBefore, languageProps, passage, type Mark, type Passage } from './passage-view.ts';
import type { Place, Review, Verdict } from './places.ts';
import { showThreads, type Thread } from './thread-view.ts';

export interface CardContext {
  comparison: Comparison;
  names: say.SideNames;
  langs: Record<say.Side, LangCode>;
  /** English made from one side, one text for each segment. */
  english?: { side: say.Side; sentences: string[] } | undefined;
  review(key: string): Review;
  onReview(key: string, review: Review): void;
  onShowInDocument(key: string): void;
}

const SIDES = ['original', 'other'] as const;
const VERDICTS: Verdict[] = ['fine', 'change'];

const thread = (id: string): string => `fact-${id}`;

/** Every fact in the two passages, with the ids that tie the two ends of a thread together. */
export function marksOf(place: Place, side: say.Side): Mark[] {
  const { finding, links } = place;
  const changed = finding.original.length > 0 && finding.other.length > 0;
  const own = finding[side].map((span: Span, index): Mark => ({
    id: thread(`found-${index}`),
    span,
    kind: changed ? 'broken' : 'lost',
  }));
  return [...own, ...links.map((link, index): Mark => ({ id: thread(`link-${index}`), span: link[side], kind: 'joined' }))];
}

function threadsOf(place: Place, shown: Record<say.Side, Passage>): Thread[] {
  const { finding, links } = place;
  const [left, right] = [shown.original.marks, shown.other.marks];
  const changed = finding.original.length > 0 && finding.other.length > 0;
  const longest = Math.max(finding.original.length, finding.other.length);
  const own = Array.from({ length: longest }, (_, index): Thread => {
    const id = thread(`found-${index}`);
    return { kind: changed && left.has(id) && right.has(id) ? 'broken' : 'loose', from: left.get(id), to: right.get(id) };
  });
  const joined = links.map((_, index): Thread => {
    const id = thread(`link-${index}`);
    return { kind: 'joined', from: left.get(id), to: right.get(id) };
  });
  return [...joined.filter(({ from, to }) => from && to), ...own.filter(({ from, to }) => from || to)];
}

const EXCERPT = 3;

/**
 * The passages of a place, and how many more there are. Only the end of a text
 * that the other one does not have is cut, because it can be very long.
 */
export function excerpt({ finding, ...place }: Place, side: say.Side): { ids: number[]; more: number } {
  const all = place[side];
  const ids = finding.check === 'passage' && all.length >= say.MANY_PASSAGES ? all.slice(0, EXCERPT) : all;
  return { ids, more: all.length - ids.length };
}

/** The English made from a passage, where the user asked for it. */
export function englishUnder(
  ids: number[],
  side: say.Side,
  english: CardContext['english'],
): HTMLElement | undefined {
  if (english?.side !== side || ids.length === 0) return undefined;
  return el(
    'div',
    { class: 'english', lang: 'en', dir: 'ltr' },
    el('p', { class: 'english-label' }, say.englishOf()),
    el('p', { class: 'english-text' }, ids.map((id) => english.sentences[id] ?? '').join(' ')),
  );
}

/** What stands before a cell of a table, in a lighter tone. */
export function tableContext(segments: Segment[], ids: number[], lang: LangCode): HTMLElement | undefined {
  const cells = cellsBefore(segments, ids);
  if (cells.length === 0) return undefined;
  const texts = cells.flatMap(({ text }, index) => [index > 0 && ' · ', el('bdi', languageProps(lang), text)]);
  return el('p', { class: 'passage-before' }, `${say.beforeInTable()} `, ...texts);
}

function passages(place: Place, context: CardContext): HTMLElement {
  const { comparison, names, langs, english } = context;
  const shown = Object.fromEntries(
    SIDES.map((side) => [side, passage(comparison[side], excerpt(place, side).ids, langs[side], marksOf(place, side))]),
  ) as Record<say.Side, Passage>;
  const column = (side: say.Side): HTMLElement => {
    const { ids, more } = excerpt(place, side);
    return el(
      'div',
      { class: `column column-${side}` },
      el('p', { class: 'column-name' }, names.heading[side]),
      tableContext(comparison[side], ids, langs[side]),
      ids.length > 0 ? shown[side].node : el('p', { class: 'no-passage' }, say.nothingCorresponds(names, side)),
      englishUnder(ids, side, english),
      more > 0 && el('p', { class: 'no-passage' }, say.morePassages(more)),
    );
  };
  const [original, other] = [column('original'), column('other')];
  const frame = el('div', { class: 'facing' }, original, other);
  showThreads({ frame, original, other, threads: threadsOf(place, shown), layout: 'columns' });
  return frame;
}

function verdictButtons(place: Place, number: number, context: CardContext): [buttons: HTMLElement, onPaper: HTMLElement] {
  const onPaper = el('p', { class: 'place-marked' }, say.markedAs(context.review(place.key).verdict));
  const buttons = VERDICTS.map((verdict) =>
    el(
      'button',
      {
        type: 'button',
        class: `button verdict verdict-${verdict}`,
        'data-control': verdict,
        'aria-pressed': String(context.review(place.key).verdict === verdict),
        on: {
          click: () => {
            const { verdict: before, note } = context.review(place.key);
            // Pressing the same button again takes the mark away.
            context.onReview(place.key, before === verdict ? { note } : { note, verdict });
            const now = context.review(place.key).verdict;
            buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(VERDICTS[index] === now)));
            onPaper.textContent = say.markedAs(now);
          },
        },
      },
      say.verdict(verdict),
    ),
  );
  return [el('div', { class: 'verdicts', role: 'group', 'aria-label': say.verdictsFor(number) }, ...buttons), onPaper];
}

function noteField(place: Place, number: number, context: CardContext): [button: HTMLElement, field: HTMLElement] {
  const id = `note-${context.names.mode}-${number}`;
  const { note } = context.review(place.key);
  const text = el('textarea', {
    id,
    rows: 2,
    'data-control': 'note',
    on: { input: () => context.onReview(place.key, { ...context.review(place.key), note: text.value }) },
  });
  text.value = note;
  const field = el('div', { class: 'note', hidden: note === '' }, el('label', { for: id }, say.noteFor(number)), unsaved(text));
  const button = el(
    'button',
    {
      type: 'button',
      class: 'link-button',
      'aria-expanded': String(note !== ''),
      'aria-controls': `${id}-field`,
      'data-control': 'add-note',
      on: {
        click: () => {
          // A note that holds text stays in view, so that it is not forgotten.
          field.hidden = !field.hidden && text.value.trim() === '';
          button.setAttribute('aria-expanded', String(!field.hidden));
          if (!field.hidden) text.focus();
        },
      },
    },
    say.addNote(),
  );
  field.id = `${id}-field`;
  return [button, field];
}

export function placeCard(place: Place, number: number, context: CardContext): HTMLLIElement {
  const { finding, key, carried } = place;
  const { names } = context;
  const headingId = `place-${names.mode}-${number}`;
  // Hints stand in a group that has a heading of its own.
  const heading = place.group === 'main' ? 'h3' : 'h4';
  const [noteButton, note] = noteField(place, number, context);
  const [verdicts, marked] = verdictButtons(place, number, context);
  return el(
    'li',
    { class: 'place', 'data-key': key },
    el(
      'article',
      { 'aria-labelledby': headingId },
      el(
        'header',
        { class: 'place-head' },
        el('p', { class: 'place-number' }, el('span', { class: 'visually-hidden' }, say.placeNumber(number)), el('span', { 'aria-hidden': 'true' }, String(number))),
        el(
          'div',
          {},
          el('p', { class: 'place-check' }, say.checkLabel(finding.check)),
          el(heading, { id: headingId, class: 'place-sentence', tabindex: -1 }, say.findingSentence(finding, names)),
          carried && el('p', { class: 'place-carried' }, say.carriedOver()),
        ),
      ),
      passages(place, context),
      el('p', { class: 'ask' }, el('strong', {}, `${say.askLabel(names.mode)}: `), say.findingQuestion(finding, names)),
      el(
        'div',
        { class: 'place-actions' },
        verdicts,
        noteButton,
        el(
          'button',
          { type: 'button', class: 'link-button', 'data-control': 'show', on: { click: () => context.onShowInDocument(key) } },
          say.showInDocument(),
          el('span', { class: 'visually-hidden' }, `, ${say.placeNumber(number).toLowerCase()}`),
        ),
      ),
      marked,
      note,
    ),
  );
}

