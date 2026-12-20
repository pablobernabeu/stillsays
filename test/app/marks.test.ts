import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Comparison, Finding } from '../../src/engine/types.ts';
import { keep, settle, type Kept, type Settled } from '../../src/app/marks.ts';
import { placeKey, placesOf, type Place, type Review } from '../../src/app/places.ts';
import { comparison, finding } from './help.ts';

const ENGLISH = ['Please call us.', 'Tell us at least 48 hours before the trip.', 'The trip costs £65.'];
const POLISH = ['Prosimy o telefon.', 'Prosimy o informację najpóźniej 24 godziny przed wycieczką.', 'Wycieczka kosztuje 56 funtów.'];

const places = (from: Comparison): Place[] => placesOf(from, new Map(), () => 'main');

/** A changed value at a given place of both texts. */
const changed = (at: number, originalValue: string, otherValue: string, start = 0): Finding =>
  finding({
    id: `number-${at}`,
    pair: at,
    original: [{ segment: at, start, end: start + originalValue.length }],
    other: [{ segment: at, start, end: start + otherValue.length }],
    originalValue,
    otherValue,
  });

const hours = changed(1, '48', '24', 17);
const price = changed(2, '£65', '56', 15);

const noted = (from: Comparison, at: number, review: Review): Kept[] => {
  const list = places(from);
  return keep(list, new Map([[list[at]!.key, review]]), from);
};

const settleIn = (before: Kept[], now: Comparison): Settled => settle(before, places(now), now);
const note: Review = { verdict: 'change', note: 'Ask Anna about 48 hours' };
const before = comparison([hours, price], ENGLISH, POLISH);

describe('a note after a new comparison', () => {
  test('stays with the same finding in the same texts', () => {
    const { reviews, loose } = settleIn(noted(before, 0, note), before);
    assert.deepEqual([...reviews.values()], [note]);
    assert.equal(loose.length, 0);
  });

  test('stays when another word of the same sentence was corrected', () => {
    const edited = POLISH.with(1, 'Prosimy o kontakt najpóźniej 24 godziny przed wycieczką.');
    const after = comparison([changed(1, '48', '24', 20), price], ENGLISH, edited);
    const { reviews } = settleIn(noted(before, 0, note), after);
    assert.equal(reviews.get(places(after)[0]!.key), note);
    assert.equal(reviews.size, 1);
  });

  test('moves along when a paragraph was put before it', () => {
    const after = comparison([changed(2, '48', '24', 17), changed(3, '£65', '56', 15)], ['Hello.', ...ENGLISH], ['Cześć.', ...POLISH]);
    const { places: list, reviews } = settleIn(noted(before, 0, note), after);
    assert.equal(list.find(({ key }) => reviews.get(key) === note)?.finding.originalValue, '48');
  });

  test('does not move to a neighbour that was in the list all along', () => {
    const words = ['Due on 5 May and 6 May.', 'x', 'y'];
    const [first, second] = [changed(0, '5', '7', 7), changed(0, '6', '8', 17)];
    const from = comparison([first, second], words);
    const { places: list, reviews } = settleIn(noted(from, 0, note), comparison([second], words));
    assert.equal(reviews.get(placeKey(second)), undefined);
    assert.equal(list.length, 2);
    assert.equal(list.find(({ key }) => reviews.get(key) === note)?.carried, true);
  });

  test('keeps its place in the list when the checks no longer flag it', () => {
    const { places: list, reviews } = settleIn(noted(before, 0, note), comparison([price], ENGLISH, POLISH));
    assert.deepEqual(list.map(({ carried }) => carried), [true, false]);
    assert.equal(reviews.get(list[0]!.key), note);
  });

  test('is kept apart when its passage was rewritten, and returns with the passage', () => {
    const other = comparison([price], ENGLISH.with(1, 'Nothing else.'), POLISH.with(1, 'Nic więcej.'));
    const gone = settleIn(noted(before, 0, note), other);
    assert.deepEqual([gone.places.length, gone.reviews.size, gone.dropped], [1, 0, 0]);
    assert.deepEqual(gone.loose.map(({ review }) => review), [note]);
    const back = settleIn([...keep(gone.places, gone.reviews, other), ...gone.loose], before);
    assert.equal(back.reviews.get(placeKey(hours)), note);
    assert.equal(back.loose.length, 0);
  });
});

describe('other marks after a new comparison', () => {
  test('a bare mark without its passage is counted, not kept', () => {
    const other = comparison([], ENGLISH.with(1, 'Nothing else.'), POLISH.with(1, 'Nic więcej.'));
    const gone = settleIn(noted(before, 0, { verdict: 'fine', note: ' ' }), other);
    assert.deepEqual([gone.loose.length, gone.dropped], [0, 1]);
  });

  test('a place without a mark goes when the checks no longer flag it', () => {
    const { places: list, reviews } = settleIn(keep(places(before), new Map(), before), comparison([price], ENGLISH, POLISH));
    assert.deepEqual([list.length, reviews.size], [1, 0]);
  });

  test('a mark moves to the part that is left of a longer finding', () => {
    const whole = finding({ check: 'passage', change: 'missing', pair: 1, original: [{ segment: 1, start: 0, end: 42 }], other: [] });
    const part = { ...whole, original: [{ segment: 1, start: 0, end: 20 }] };
    const { reviews } = settleIn(noted(comparison([whole], ENGLISH, POLISH), 0, note), comparison([part], ENGLISH, POLISH));
    assert.equal(reviews.get(placeKey(part)), note);
  });
});
