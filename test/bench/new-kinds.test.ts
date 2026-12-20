import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as edits from '../../bench/edits.ts';
import type { Partner, SentenceEdit } from '../../bench/edits.ts';
import { inListLabel } from '../../bench/plant.ts';
import { randomFrom } from '../../bench/random.ts';

/** Every outcome of an edit of an English sentence over many seeds, with the translation beside it. */
function outcomes(edit: SentenceEdit, text: string, partner: Partner): string[] {
  const found = new Set<string>();
  for (let seed = 0; seed < 60; seed++) found.add(edit(text, 'en', randomFrom(`test ${seed}`), partner)?.text ?? '');
  return [...found].sort();
}

const spanish = (text: string): Partner => ({ text, lang: 'es' });

describe('kinds of error planted since 0.2.0', () => {
  it('changes a unit or a currency only where the translation holds the figure', () => {
    assert.deepEqual(outcomes(edits.changeUnit, 'Take 5 mg twice a day.', spanish('Tome 5 mg dos veces al día.')), ['Take 5 g twice a day.', 'Take 5 kg twice a day.']);
    assert.deepEqual(outcomes(edits.changeUnit, 'Pay £50 now.', spanish('Pague 50 £ ahora.')), ['Pay $50 now.', 'Pay €50 now.']);
    assert.deepEqual(outcomes(edits.changeUnit, 'Take 5 mg twice a day.', spanish('Tome la dosis dos veces al día.')), ['']);
  });

  it('reverses a limit before a figure', () => {
    assert.deepEqual(outcomes(edits.reverseLimit, 'Wait at least 4 hours.', spanish('Espere al menos 4 horas.')), ['Wait at most 4 hours.']);
    assert.deepEqual(outcomes(edits.reverseLimit, 'Take no more than 8 tablets.', spanish('No tome más de 8 comprimidos.')), ['Take more than 8 tablets.']);
    assert.deepEqual(outcomes(edits.reverseLimit, 'It was £846 up to 31 March 2026.', spanish('Era de 846 £ hasta el 31 de marzo de 2026.')), ['It was £846 from 31 March 2026.']);
  });

  it('replaces a weekday that the translation names too', () => {
    const changed = outcomes(edits.changeWeekday, 'Come on Monday 8 March.', spanish('Venga el lunes 8 de marzo.'));
    assert.ok(changed.length > 1 && changed.every((text) => /^Come on (?:Tues|Wednes|Thurs|Fri|Satur|Sun)day 8 March\.$/.test(text)), changed.join(' | '));
    assert.deepEqual(outcomes(edits.changeWeekday, 'Come on Good Friday.', spanish('Venga el Viernes Santo.')), ['']);
  });

  it('exchanges two values of the same sort between neighbouring sentences', () => {
    const edit = edits.exchangeValues('You pay £15 a week.', 'You get £85 back.', 'en', randomFrom('test'), {
      first: spanish('Paga 15 £ a la semana.'), second: spanish('Recibe 85 £.'),
    });
    assert.deepEqual(edit?.map(({ text }) => text), ['You pay £85 a week.', 'You get £15 back.']);
    // A day of a date is not exchanged with a count.
    assert.equal(edits.exchangeValues('It opens on 10 March.', 'It has 39 rooms.', 'en', randomFrom('test'), {
      first: spanish('Abre el 10 de marzo.'), second: spanish('Tiene 39 habitaciones.'),
    }), undefined);
  });

  it('tells an error in a list label from one in the item', () => {
    assert.equal(inListLabel('(4) Bring your passport.', '(5) Bring your passport.'), true);
    assert.equal(inListLabel('4. Bring 2 photos.', '4. Bring 3 photos.'), false);
    assert.equal(inListLabel('Bring 2 photos.', 'Bring 3 photos.'), false);
    assert.equal(inListLabel('7.30 am', '8.30 am'), false);
  });
});
