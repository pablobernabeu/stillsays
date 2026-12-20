/**
 * Faults of version 0.2.0 of the checks that came to light after its rules had
 * been frozen. The released engine stays as it is, so each test below pins the
 * fault down as it stands, and the next version of the checks is to mend it
 * and turn the expectation round. docs/DESIGN.md lists the same faults.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { brief, pairOf } from './help.ts';

describe('faults of version 0.2.0, kept for the next version of the checks', () => {
  // Medical journals in the house style of The Lancet write decimals with a raised dot. In Bio-MQM, read on
  // 19 December 2026, 146 of the 267 main findings stood in English sentences that write decimals this way.
  it("reads a decimal written with a raised dot ('13·4') as two figures", () => {
    const { findings } = pairOf('Mortality fell to 13·4 per cent in 2019.', 'es', 'La mortalidad bajó al 13,4 % en 2019.');
    assert.deepEqual(brief(findings), ['strong number changed 4 per cent > 13,4 %', 'weak number missing 13']);
  });

  it('reads the same decimal with a full stop as one figure', () => {
    const { findings } = pairOf('Mortality fell to 13.4 per cent in 2019.', 'es', 'La mortalidad bajó al 13,4 % en 2019.');
    assert.deepEqual(brief(findings), []);
  });

  it.todo("reads '13·4' as one figure, the same as '13.4' and '13,4'");
});
