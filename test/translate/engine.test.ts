import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { hasModel, openEngine } from '../../scripts/node-translator.ts';
import type { Engine } from '../../src/translate/engine.ts';
import { TranslateError } from '../../src/translate/errors.ts';
import { splitLong } from '../../src/translate/sentences.ts';

const skip = hasModel('es') ? false : "no Spanish model, run 'npm run models -- es'";

describe('the engine with the Spanish model', { skip }, () => {
  let engine: Engine | undefined;
  const translate = (text: string): string => engine?.translate([text])[0] ?? '';

  before(async () => {
    engine = await openEngine('es');
  });

  after(() => {
    engine = undefined;
  });

  it('keeps figures and negation in simple sentences', () => {
    assert.match(translate('No tome más de 4 comprimidos en 24 horas.'), /\b(?:not?|don.t)\b.*4.*24/i);
    assert.match(translate('Debe pagar 1.250,50 € antes del 12 de mayo de 2026.'), /1[.,]?250[.,]50.*12.*2026|12.*2026.*1[.,]?250[.,]50/);
  });

  it('gives the same result each time', () => {
    const text = 'Si no puede venir, llame al consultorio.';
    assert.equal(translate(text), translate(text));
  });

  it('keeps the end of a long sentence once it is split', () => {
    const items = Array.from({ length: 24 }, (_, at) => `la habitación ${at + 101} está cerrada`);
    const translation = splitLong(`${items.join(', ')}.`).map(translate).join(' ');
    const missing = items.filter((_, at) => !translation.includes(String(at + 101)));
    assert.ok(missing.length <= 1, `missing: ${missing.join(', ')}`);
  });

  it('survives text without sense', () => {
    for (const text of ['a'.repeat(5000), 'ñ '.repeat(30), '😀👍🏽', '<b>', '\u0301', '\\n ||| <s> </s>']) {
      assert.equal(typeof translate(text), 'string');
    }
  });
});

describe('the engine without enough memory', { skip }, () => {
  it('says so', async () => {
    const work = openEngine('es', 96 * 1024 * 1024).then((engine) => engine.translate(['Venga mañana.']));
    await assert.rejects(work, (error) => error instanceof TranslateError && error.code === 'no-memory');
  });
});
