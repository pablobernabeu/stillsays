/** Both documents in full, passage beside passage, with the places numbered in the middle. */

import type { Pair } from '../engine/types.ts';
import { el } from './dom.ts';
import * as say from './messages.ts';
import { passage } from './passage-view.ts';
import { englishUnder, marksOf, type CardContext } from './place-card.ts';
import type { Place } from './places.ts';

export interface DocumentView {
  node: HTMLElement;
  /** The button that stands for a place. */
  buttonOf(key: string): HTMLButtonElement | undefined;
}

/**
 * The pair that a place belongs to. The pairing may have changed since a
 * place was marked, so the passages are looked up again.
 */
function pairOf(place: Place, pairs: Pair[]): number {
  return pairs.findIndex(
    ({ original, other }) =>
      place.original.some((id) => original.includes(id)) || (place.original.length === 0 && place.other.some((id) => other.includes(id))),
  );
}

export function documentView(places: Place[], context: CardContext, onOpen: (key: string) => void): DocumentView {
  const { comparison, names, langs, english } = context;
  const buttons = new Map<string, HTMLButtonElement>();
  const placesAt = new Map<number, { place: Place; number: number }[]>();
  places.forEach((place, index) => {
    const pair = pairOf(place, comparison.pairs);
    placesAt.set(pair, [...(placesAt.get(pair) ?? []), { place, number: index + 1 }]);
  });

  const rows = comparison.pairs.map((pair, index) => {
    const here = placesAt.get(index) ?? [];
    const cell = (side: say.Side): HTMLElement => {
      const marks = here.flatMap(({ place }) => marksOf(place, side).filter(({ kind }) => kind !== 'joined'));
      return el(
        'td',
        { class: 'document-text' },
        passage(comparison[side], pair[side], langs[side], marks).node,
        englishUnder(pair[side], side, english),
      );
    };
    const numbers = here.map(({ place, number }) => {
      const button = el(
        'button',
        {
          type: 'button',
          class: `place-dot place-dot-${place.group}`,
          'aria-label': say.placeButton(number, place.finding.check),
          on: { click: () => onOpen(place.key) },
        },
        String(number),
      );
      buttons.set(place.key, button);
      return button;
    });
    const onlyHints = here.length > 0 && here.every(({ place }) => place.group === 'hint');
    return el('tr', { class: onlyHints ? 'has-places only-hints' : here.length > 0 ? 'has-places' : undefined }, cell('original'), el('td', { class: 'document-places' }, ...numbers), cell('other'));
  });

  const node = el(
    'div',
    { class: 'document' },
    el('p', { class: 'document-explained' }, say.documentExplained(places.length)),
    el(
      'table',
      {},
      el(
        'thead',
        {},
        el(
          'tr',
          {},
          el('th', { scope: 'col' }, names.heading.original),
          el('th', { scope: 'col' }, el('span', { class: 'visually-hidden' }, say.documentPlaces())),
          el('th', { scope: 'col' }, names.heading.other),
        ),
      ),
      el('tbody', {}, ...rows),
    ),
  );
  return { node, buttonOf: (key) => buttons.get(key) };
}
