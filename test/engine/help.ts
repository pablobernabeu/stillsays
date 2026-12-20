import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Block, BlockKind, CompareOptions, Comparison, DocumentInput, Fact, Finding, LangCode } from '../../src/engine/index.ts';
import { compare, extractFacts } from '../../src/engine/index.ts';

const KINDS: Record<string, BlockKind> = { '#': 'heading', '*': 'list-item', '|': 'table-cell', '^': 'footnote' };

/** Reads a small plain-text form: one block per line, with '# ', '* ', '| ' or '^ ' for its kind. */
export function document(lang: LangCode, text: string): DocumentInput {
  const blocks = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line): Block => {
      const kind = line[1] === ' ' ? KINDS[line[0]!] : undefined;
      return kind ? { kind, text: line.slice(2) } : { kind: 'paragraph', text: line };
    });
  return { lang, blocks };
}

/** One passage on each side, kept whole so that the pairing plays no part. */
export function pairOf(english: string, lang: LangCode, other: string, options: CompareOptions = { mode: 'translation' }): Comparison {
  const whole = (code: LangCode, text: string): DocumentInput => ({ lang: code, blocks: [{ kind: 'heading', text }] });
  return compare(whole('en', english), whole(lang, other), options);
}

export function rewrite(original: string, other: string): Comparison {
  return compare(document('en', original), document('en', other), { mode: 'rewrite' });
}

/** Findings in short form, such as 'strong number changed 12 > 21'. */
export function brief(findings: Finding[]): string[] {
  return findings.map(({ strength, check, change, originalValue, otherValue, note }) => {
    const values = change === 'changed' ? `${originalValue} > ${otherValue}` : (originalValue ?? otherValue);
    return `${strength} ${check} ${change} ${values}${note ? ` (${note})` : ''}`;
  });
}

/** Facts in short form, such as 'time 17:30'. */
export function values(text: string, lang: LangCode, kinds?: Fact['kind'][]): string[] {
  return extractFacts(text, lang)
    .filter((fact) => !kinds || kinds.includes(fact.kind))
    .map((fact) => `${fact.kind} ${fact.value}`);
}

/** What a reader of the page would see: a main finding, only hints, or nothing. */
type Outcome = 'main' | 'hint' | 'none';

function outcome(english: string, lang: LangCode, other: string): [Outcome, string[]] {
  const paragraph = (code: LangCode, text: string): DocumentInput => ({ lang: code, blocks: [{ kind: 'paragraph', text }] });
  const options: CompareOptions = { mode: lang === 'en' ? 'rewrite' : 'translation' };
  const { findings } = compare(paragraph('en', english), paragraph(lang, other), options);
  const main = findings.some(({ strength }) => strength === 'strong');
  return [main ? 'main' : findings.length > 0 ? 'hint' : 'none', brief(findings)];
}

/** 'no main' leaves open whether there is a hint. Two English texts are read as a rewrite. */
export function findsIn(what: string, cases: [expected: Outcome | 'no main', english: string, lang: LangCode, other: string][]): void {
  describe(what, () => {
    for (const [expected, english, lang, other] of cases) {
      it(`${english} / ${other}: ${expected}`, () => {
        const [found, findings] = outcome(english, lang, other);
        const right = expected === 'no main' ? found !== 'main' : found === expected;
        assert.ok(right, findings.join('\n') || 'no finding');
      });
    }
  });
}
