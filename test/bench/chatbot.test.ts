import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pointsTo, type AnswerFile, type KeyFile, type PlantedError, type Task } from '../../bench/chatbot/items.ts';
import { scoreAnswers } from '../../bench/chatbot/score.ts';

const task: Task = {
  id: 't01', mode: 'translation', lang: 'es',
  original: 'The visit costs £25. Please arrive 15 minutes early. You do not need to bring your passport with you.',
  other: 'La visita cuesta 52 libras. Llegue 15 minutos antes. No necesita traer su pasaporte.',
};
const planted: PlantedError = {
  error: 'digits-swapped', side: 'other', from: '25', to: '52',
  sentences: { original: 'The visit costs £25.', other: 'La visita cuesta 52 libras.' },
};

describe('places that a chatbot points to', () => {
  it('accepts the sentence, a part of it or the figure alone', () => {
    for (const place of [
      { original: 'The visit costs £25.', other: 'La visita cuesta 52 libras.' },
      { original: '£25', other: '52 libras' },
      { original: '', other: '«la visita cuesta 52 libras»' },
      { original: 'costs £25' },
    ]) {
      assert.equal(pointsTo(place, planted, task), true, JSON.stringify(place));
    }
  });

  it('turns down other places', () => {
    for (const place of [{ original: '15 minutes', other: '15 minutos' }, { original: '', other: '' }, {}, { original: 'You do not need to bring your passport' }]) {
      assert.equal(pointsTo(place, planted, task), false, JSON.stringify(place));
    }
  });

  it('does not accept words that stand in several sentences', () => {
    const twice: Task = { ...task, original: 'Pay £25. Keep £25.' };
    assert.equal(pointsTo({ original: '£25' }, { ...planted, sentences: { original: 'Pay £25.', other: '' } }, twice), false);
  });

  it('needs the missing sentence itself when one was left out', () => {
    const missing: PlantedError = { ...planted, error: 'sentence-dropped', sentences: { original: 'Please arrive 15 minutes early.', other: '' } };
    assert.equal(pointsTo({ original: 'Please arrive 15 minutes early.', other: '' }, missing, task), true);
    assert.equal(pointsTo({ original: 'The visit costs £25.', other: '' }, missing, task), false);
  });
});

describe('scores', () => {
  const key: KeyFile = { about: '', key: [{ id: 't01', source: 'a', planted }, { id: 't02', source: 'b', planted: null }, { id: 't03', source: 'c', planted }] };
  const tasks = key.key.map(({ id }) => ({ ...task, id }));

  it('counts catches, other places and missing answers', () => {
    const answers: AnswerFile = {
      by: 'test', date: '2026-12-16',
      answers: [
        { id: 't01', differences: [{ original: '£25' }, { original: '15 minutes' }] },
        { id: 't02', differences: [{ original: '£25' }] },
      ],
    };
    const { caught, withError, intact, intactFlagged, otherPlaces, unanswered } = scoreAnswers('answers-test.json', answers, tasks, key);
    assert.deepEqual({ caught, withError, intact, intactFlagged, otherPlaces, unanswered }, {
      caught: 1, withError: 2, intact: 1, intactFlagged: 1, otherPlaces: 2, unanswered: ['t03'],
    });
  });
});
