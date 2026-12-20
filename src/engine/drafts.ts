/** The shape of a finding before it gets its number, and what every check shares. */
import type { CheckId, FactKind, Finding, Span } from './types.ts';
import type { SideName } from './matching.ts';

export type Draft = Omit<Finding, 'id'>;

export const CHECK_OF: Record<FactKind, CheckId> = {
  number: 'number', money: 'number', percentage: 'number', phone: 'number', date: 'date', time: 'time',
  link: 'link', email: 'link', negation: 'negation', obligation: 'obligation', condition: 'obligation',
};

export const span = (segment: number, { start, end }: { start: number; end: number }): Span => ({ segment, start, end });

/** A finding about something that only one side has. */
export function oneSided(check: CheckId, side: SideName, pair: number, spans: Span[], text: string | undefined): Draft {
  const value = text === undefined ? {} : side === 'original' ? { originalValue: text } : { otherValue: text };
  return {
    check, change: side === 'original' ? 'missing' : 'added', strength: 'weak', basis: 'rules', pair,
    original: side === 'original' ? spans : [], other: side === 'other' ? spans : [], ...value,
  };
}
