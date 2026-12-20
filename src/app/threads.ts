/**
 * Pairs the facts that agree in two passages, so that the page can draw a
 * thread between them. This is for display only: what differs is decided by
 * the engine, and a fact without a partner here simply gets no thread.
 */

import { extractFacts } from '../engine/index.ts';
import type { Comparison, Fact, FactKind, LangCode, Span } from '../engine/types.ts';

export interface FactLink {
  original: Span;
  other: Span;
}

interface PlacedFact extends Fact {
  segment: number;
}

const FIGURES = new Set<FactKind>(['number', 'money', 'percentage']);
const THREADED = new Set<FactKind>([...FIGURES, 'date', 'time', 'link', 'email', 'phone', 'negation']);

/** '15:15' and '03:15' are the same time in a text that writes the half of the day in words. */
function clock(value: string): string {
  const [hours = '', minutes = '00'] = value.split(':');
  return `${Number(hours) % 12}:${minutes}`;
}

function sameFact(a: Fact, b: Fact): boolean {
  if (a.kind === 'negation' || b.kind === 'negation') return a.kind === b.kind;
  if (a.kind === 'time' || b.kind === 'time') return clock(a.value) === clock(b.value);
  if (a.kind === 'date' && b.kind === 'date') return a.value.slice(-5) === b.value.slice(-5);
  return a.value === b.value && (a.kind === b.kind || (FIGURES.has(a.kind) && FIGURES.has(b.kind)));
}

const overlaps = (fact: PlacedFact, spans: Span[]): boolean =>
  spans.some(({ segment, start, end }) => segment === fact.segment && start < fact.end && fact.start < end);

const spanOf = ({ segment, start, end }: PlacedFact): Span => ({ segment, start, end });

/**
 * Links for every pair of passages that has a finding. Facts that belong to a
 * finding are left out, because they get a broken thread of their own.
 */
export function agreeingFacts(
  comparison: Comparison,
  langs: { original: LangCode; other: LangCode },
): Map<number, FactLink[]> {
  const links = new Map<number, FactLink[]>();
  for (const index of new Set(comparison.findings.map(({ pair }) => pair))) {
    const pair = comparison.pairs[index];
    if (!pair || pair.original.length === 0 || pair.other.length === 0) continue;
    const findings = comparison.findings.filter((finding) => finding.pair === index);
    const factsOf = (side: 'original' | 'other'): PlacedFact[] => {
      const taken = findings.flatMap((finding) => finding[side]);
      return pair[side].flatMap((segment) =>
        extractFacts(comparison[side][segment]?.text ?? '', langs[side])
          .filter(({ kind }) => THREADED.has(kind))
          .map((fact) => ({ ...fact, segment }))
          .filter((fact) => !overlaps(fact, taken)),
      );
    };
    const left = factsOf('other');
    const found: FactLink[] = [];
    for (const fact of factsOf('original')) {
      const at = left.findIndex((candidate) => sameFact(fact, candidate));
      if (at < 0) continue;
      const [partner] = left.splice(at, 1);
      found.push({ original: spanOf(fact), other: spanOf(partner!) });
    }
    links.set(index, found);
  }
  return links;
}
