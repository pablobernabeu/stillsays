import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import type { BlindFile } from '../../bench/blind-judgements.ts';
import type { DetailedEvidence, DetailedRow } from '../../bench/evidence.ts';
import type { Judgement } from '../../bench/judgements.ts';
import { ERROR_KINDS } from '../../bench/plant.ts';
import { displayOfStrong, displayOfWeak, RELEASE_RULE } from '../../bench/statistics.ts';
import { root } from '../../scripts/models.ts';

const load = <T>(path: string): T => JSON.parse(readFileSync(resolve(root, path), 'utf8')) as T;

describe('published files', () => {
  const { languages, rows, releaseRule } = load<DetailedEvidence>('public/evidence.json');

  it('holds sound counts', () => {
    assert.deepEqual(releaseRule, RELEASE_RULE);
    const kinds = new Set(ERROR_KINDS.map(({ id }) => id));
    for (const row of rows) {
      const name = `${row.lang} ${row.check} ${row.error}`;
      assert.ok(kinds.has(row.error), name);
      assert.ok(row.caughtStrong <= row.caught && row.caught <= row.planted && row.planted > 0, name);
      assert.ok(row.intactFlaggedStrong <= row.intactFlagged && row.intactFlagged <= row.intactSentences, name);
    }
    const names = rows.map(({ mode, lang, check, basis, error, corpus }) => [mode, lang, check, basis, error, corpus].join('|'));
    assert.equal(new Set(names).size, names.length, 'no figure is published twice');
  });

  it('says of every figure how often its text had been used', () => {
    assert.ok(rows.every(({ use }) => use === 'untouched' || use === 'second use'));
    const { firstUse } = load<{ firstUse: { rows: DetailedRow[] } }>('public/evidence.json');
    assert.ok(firstUse.rows.length > 0 && firstUse.rows.every(({ use, lang }) => use === 'first use' && lang !== 'ku'));
  });

  it('shows each check as the release rule says, on untouched text where there is any', () => {
    const groups = new Map<string, DetailedRow[]>();
    for (const row of rows) {
      const name = [row.mode, row.lang, row.check, row.basis].join('|');
      groups.set(name, [...(groups.get(name) ?? []), row]);
    }
    for (const [name, group] of groups) {
      const untouched = group.filter(({ use }) => use === 'untouched');
      const deciding = untouched.length > 0 ? untouched : group;
      // Each kind of error repeats the count of its text, which enters once.
      const texts = [...new Map(deciding.map((row) => [row.corpus, row])).values()];
      const sum = (pick: (row: DetailedRow) => number): number => texts.reduce((total, row) => total + pick(row), 0);
      const sentences = sum(({ intactSentences }) => intactSentences);
      const strong = sum(({ falseFlagsInDocumentsStrong }) => falseFlagsInDocumentsStrong);
      const { lang, check, basis } = group[0]!;
      const status = languages.find((language) => language.lang === lang);
      assert.equal(status?.display[check]?.[basis], displayOfStrong(strong, sentences), name);
      assert.equal(status?.decidedOn?.[check]?.[basis], untouched.length > 0 ? 'untouched' : 'second use', name);
      // Where the hints are shown, the published count of all findings is the count of the deciding texts.
      if (status?.weakDisplay[check]?.[basis] === 'hint') {
        assert.equal(displayOfWeak(sum(({ falseFlagsInDocuments }) => falseFlagsInDocuments ?? 0) - strong, sentences), 'hint', name);
      }
    }
  });

  it('names the judge of the findings on correct text and keeps a reason for each verdict', () => {
    const blind = load<BlindFile>('bench/data/judgements-0.2.0.json');
    assert.equal(blind.judge.model, 'claude-opus-5-5');
    assert.equal(blind.judge.checkedByPerson, false);
    assert.equal(blind.judgements.length, blind.counts.all!.total);
    for (const { verdict, reason, raisedIn } of blind.judgements) {
      assert.ok(['real', 'harmless', 'false', 'unsure'].includes(verdict));
      assert.ok(reason.length > 10);
      assert.ok(Object.keys(raisedIn).length > 0, 'each judged finding stands in a published reading');
    }
  });

  it('gives a reason for each judgement on a rewrite', () => {
    const { judgements } = load<{ judgements: Judgement[] }>('bench/data/rewrite-judgements.json');
    for (const { verdict, reason } of judgements) {
      assert.ok(['real-change', 'harmless', 'false-flag'].includes(verdict));
      assert.ok(reason.length > 10);
    }
  });
});
