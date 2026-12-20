import { readFileSync } from 'node:fs';
import type { Comparison, Evidence, Finding } from '../../src/engine/types.ts';
import { parseEvidence } from '../../src/app/evidence-data.ts';
import { placeKey, type Place } from '../../src/app/places.ts';

/** A finding with the fields that a test does not care about filled in. */
export function finding(fields: Partial<Finding> = {}): Finding {
  return {
    id: 'number-1',
    check: 'number',
    change: 'changed',
    strength: 'strong',
    basis: 'rules',
    pair: 0,
    original: [{ segment: 0, start: 0, end: 2 }],
    other: [{ segment: 0, start: 0, end: 2 }],
    ...fields,
  };
}

/** A place whose passages are one segment on each side. */
export function place(found: Partial<Finding>, group: Place['group'] = 'main', at = 0): Place {
  const one = finding(found);
  return { key: placeKey(one), finding: one, group, original: [at], other: [at], links: [], carried: false };
}

/** Each text is a paragraph of its own, paired with the one in the same position. */
export function comparison(findings: Finding[], original = ['one', 'two', 'three'], other = original): Comparison {
  const segments = (texts: string[]): Comparison['original'] => texts.map((text, id) => ({ id, block: id, kind: 'paragraph', text }));
  return {
    mode: 'translation',
    original: segments(original),
    other: segments(other),
    pairs: original.map((_, id) => ({ original: [id], other: id < other.length ? [id] : [], score: 1 })),
    findings,
    checks: [],
    warnings: [],
  };
}

export function fixtureEvidence(): Evidence {
  const text = readFileSync(new URL('./fixtures/evidence.json', import.meta.url), 'utf8');
  return parseEvidence(JSON.parse(text))!.evidence;
}
