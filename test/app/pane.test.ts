import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { isEdited } from '../../src/app/pane.ts';

const LETTER = 'Su cita es el martes 14 de abril a las 9:30. Traiga esta carta y la lista de sus medicamentos.';

describe('a text that stands where another stood', () => {
  test('is the same one after a small change at any place', () => {
    assert.equal(isEdited(LETTER, LETTER), true);
    assert.equal(isEdited(LETTER, `${LETTER} Gracias.`), true);
    assert.equal(isEdited(LETTER, `Hola. ${LETTER}`), true);
    assert.equal(isEdited(LETTER, LETTER.replace('martes 14', 'jueves 16')), true);
    assert.equal(isEdited(LETTER, LETTER.slice(0, 30)), true);
  });

  test('is a new one when little of the old is left in it', () => {
    assert.equal(isEdited(LETTER, 'O dentista atende às segundas-feiras. Leve o cartão de saúde.'), false);
    // A letter pasted after a heading that was there before.
    assert.equal(isEdited('Su cita', `Su cita ${'Leve o cartão de saúde e não coma nada antes. '.repeat(3)}`), false);
  });

  test('counts no letter twice where the start and the end overlap', () => {
    assert.equal(isEdited('aaaa', `aaaa${'b'.repeat(5)}`), false);
    assert.equal(isEdited('aa', 'aaa'), true);
  });
});
