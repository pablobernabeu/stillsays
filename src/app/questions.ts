/** The sheet of questions that the user takes to a translator or an author. */

import { el } from './dom.ts';
import * as say from './messages.ts';
import { cellsBefore, passage } from './passage-view.ts';
import { englishUnder, excerpt, marksOf, tableContext, type CardContext } from './place-card.ts';
import { toAsk, type Numbered, type Place, type Review } from './places.ts';

interface QuestionsInput {
  places: Place[];
  /** Whether the release rule kept a finding out of these places. */
  leftOut: boolean;
  reviews: ReadonlyMap<string, Review>;
  context: CardContext;
  files: Record<say.Side, string | undefined>;
  date: Date;
  onBack(): void;
}

const SIDES = ['original', 'other'] as const;

/** One passage in a line, with the cells before it where it is part of a table. */
function lineOf({ comparison, names }: CardContext, side: say.Side, place: Place): string {
  const { ids, more } = excerpt(place, side);
  const join = (texts: string[], by: string): string => texts.join(by).replace(/\s+/g, ' ');
  const segments = comparison[side];
  const words = join(ids.map((id) => segments[id]?.text ?? ''), ' ') || say.nothingCorresponds(names, side);
  const before = join(cellsBefore(segments, ids).map(({ text }) => text), ' · ');
  return [
    `${names.heading[side]}: ${words}`,
    ...(before === '' ? [] : [`(${say.beforeInTable()} ${before})`]),
    ...(more > 0 ? [`(${say.morePassagesAfter(more)})`] : []),
  ].join(' ');
}

function questionAsText({ place, number }: Numbered, { context, reviews }: Pick<QuestionsInput, 'context' | 'reviews'>): string {
  const { names } = context;
  const review = reviews.get(place.key);
  const note = review?.note.trim();
  return [
    `${number}. ${say.findingQuestion(place.finding, names)}`,
    say.findingSentence(place.finding, names),
    ...SIDES.map((side) => lineOf(context, side, place)),
    ...(review?.verdict === 'change' ? [say.needsChange()] : []),
    ...(note ? [`${say.questionNote()}: ${note}`] : []),
  ].join('\n');
}

/** The same sheet as plain text, for an email. */
function questionsAsText(input: Omit<QuestionsInput, 'onBack'>): string {
  const { names } = input.context;
  const { asked, lessCertain, fine } = toAsk(input.places, input.reviews);
  const texts = (entries: Numbered[]): string[] => entries.map((entry) => questionAsText(entry, input));
  return [
    say.questionsTitle(names.mode),
    [
      say.questionsFrom(names, input.files, input.date),
      say.questionsLimits(names.mode),
      ...(input.leftOut ? [say.leftOutHere(names.mode)] : []),
      say.questionsWhenToAsk(names.mode),
    ].join('\n'),
    ...texts(asked),
    ...(lessCertain.length > 0 ? [`${say.lessCertain()}\n${say.lessCertainExplained()}`, ...texts(lessCertain)] : []),
    ...(asked.length + lessCertain.length === 0 ? [say.questionsNone(names.mode)] : []),
    say.questionsLeftOut(fine),
  ]
    .filter((part) => part !== '')
    .join('\n\n');
}

function questionItem({ place, number }: Numbered, input: QuestionsInput): HTMLLIElement {
  const { context, reviews } = input;
  const { names, comparison, langs, english } = context;
  const review = reviews.get(place.key);
  const note = review?.note.trim();
  return el(
    'li',
    { class: 'question', value: number },
    // Written out, because the numbers are those of the list on the page and can skip one.
    el('span', { class: 'question-number', 'aria-hidden': 'true' }, `${number}.`),
    el('p', { class: 'question-text' }, say.findingQuestion(place.finding, names)),
    el('p', { class: 'question-why' }, say.findingSentence(place.finding, names)),
    el(
      'dl',
      { class: 'question-passages' },
      ...SIDES.flatMap((side) => {
        const { ids, more } = excerpt(place, side);
        return [
          el('dt', {}, names.heading[side]),
          el(
            'dd',
            {},
            tableContext(comparison[side], ids, langs[side]),
            ids.length > 0
              ? passage(comparison[side], ids, langs[side], marksOf(place, side).filter(({ kind }) => kind !== 'joined')).node
              : say.nothingCorresponds(names, side),
            englishUnder(ids, side, english),
            more > 0 && el('p', {}, `${say.morePassagesAfter(more)}.`),
          ),
        ];
      }),
    ),
    review?.verdict === 'change' && el('p', { class: 'question-mark' }, say.needsChange()),
    note && el('p', { class: 'question-note' }, el('strong', {}, `${say.questionNote()}: `), note),
    el('p', { class: 'question-answer' }, `${say.questionAnswer()}:`),
  );
}

export function questionsSheet(input: QuestionsInput): HTMLElement {
  const { names } = input.context;
  const { asked, lessCertain, fine } = toAsk(input.places, input.reviews);
  const any = asked.length + lessCertain.length > 0;
  const markedFine = say.questionsLeftOut(fine);
  const status = el('p', { class: 'questions-status', role: 'status' });
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(questionsAsText(input));
      status.textContent = say.copied();
    } catch {
      status.textContent = say.copyFailed();
    }
  };
  const listOf = (entries: Numbered[]): HTMLElement =>
    el('ol', { class: 'question-list' }, ...entries.map((entry) => questionItem(entry, input)));
  return el(
    'section',
    { class: 'questions', 'aria-labelledby': 'questions-title' },
    el(
      'div',
      { class: 'questions-actions' },
      el('button', { type: 'button', class: 'button button-quiet', on: { click: input.onBack } }, say.backToResults()),
      any && el('button', { type: 'button', class: 'button', on: { click: () => print() } }, say.printButton()),
      any && el('button', { type: 'button', class: 'button', on: { click: () => void copy() } }, say.copyButton()),
      status,
    ),
    el('h1', { id: 'questions-title', tabindex: -1 }, say.questionsTitle(names.mode)),
    el('p', { class: 'questions-from' }, say.questionsFrom(names, input.files, input.date)),
    el(
      'div',
      { class: 'questions-limits' },
      el('p', {}, say.questionsLimits(names.mode)),
      input.leftOut && el('p', {}, say.leftOutHere(names.mode)),
      el('p', {}, say.questionsWhenToAsk(names.mode)),
    ),
    !any && el('p', {}, say.questionsNone(names.mode)),
    asked.length > 0 && listOf(asked),
    lessCertain.length > 0 && el('h2', {}, say.lessCertain()),
    lessCertain.length > 0 && el('p', { class: 'questions-less-certain' }, say.lessCertainExplained()),
    lessCertain.length > 0 && listOf(lessCertain),
    markedFine !== '' && el('p', { class: 'questions-left-out' }, markedFine),
  );
}
