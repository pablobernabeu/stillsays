/**
 * Sets the second reading of the final split, with the rules of the present
 * version, beside the first, with version 0.1.0, and writes
 * bench/data/rerun-0.2.0.json.
 *
 * The errors are planted with the same seeds as before, so for every language
 * but Kurdish (Sorani), whose code changed from 'ku' to 'ckb', each error of
 * the first reading is planted again in the same place. The comparison pairs
 * them: an error of the first reading counts as caught unless it is listed in
 * bench/data/misses-0.1.0.json.
 *
 * The first reading was published; the second one is a second use of the same
 * text, after rules were changed with the first one's misses in view.
 *
 *   node bench/second-use.ts
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CheckId, LangCode } from '../src/engine/types.ts';
import { ENGINE_VERSION } from '../src/engine/index.ts';
import { root } from '../scripts/models.ts';
import { BENCH_LANGUAGES } from './languages.ts';
import { ERROR_KINDS } from './plant.ts';
import { LAYERS, resultPath, savedResult, type ErrorCount, type LanguageResult, type Layer, type PlantedLog } from './results.ts';
import { perLetter } from './statistics.ts';

const load = <T>(path: string): T => JSON.parse(readFileSync(resolve(root, path), 'utf8')) as T;

const first = load<{ generated: string; engine: string; results: LanguageResult[] }>('bench/data/results-0.1.0.json');
const firstMisses = load<{ misses: Record<string, [string, string, string, number, string, string][]> }>('bench/data/misses-0.1.0.json').misses;
const FIRST_KINDS = new Set(ERROR_KINDS.filter(({ since }) => since === undefined).map(({ id }) => id));
const SINCE = ERROR_KINDS.filter(({ since }) => since !== undefined);

/** The code of the first reading for a language. */
const formerCode = (lang: LangCode): string => (lang === 'ckb' ? 'ku' : lang);

const firstResult = (lang: LangCode, layer: Layer): LanguageResult | undefined =>
  first.results.find((result) => result.lang === formerCode(lang) && result.layer === layer);

/** The reader of 0.2.0 drops the '- ' before a list item that 0.1.0 kept in the text of the unit. */
const bare = (text: string): string => text.replace(/^[-*•]\s+/, '');
const keyOf = (error: string, side: string, document: string, unit: number, from: string, to: string): string =>
  [error, side, document, unit, bare(from), bare(to)].join('|');

interface Count {
  planted: number;
  caught: number;
  strong: number;
}

const add = (counts: readonly Pick<ErrorCount, 'planted' | 'caught' | 'strong'>[]): Count => ({
  planted: counts.reduce((sum, count) => sum + count.planted, 0),
  caught: counts.reduce((sum, count) => sum + count.caught, 0),
  strong: counts.reduce((sum, count) => sum + count.strong, 0),
});

function flagsOf(result: LanguageResult, check: CheckId): { sentences: number; all: number; main: number } {
  const counts = check === 'link' && result.addressed ? [result.addressed] : result.intact;
  const sentences = counts.reduce((sum, count) => sum + count.sentences, 0);
  const flags = counts.reduce((sum, count) => sum + (count.checks[check]?.flags ?? 0), 0);
  const strong = counts.reduce((sum, count) => sum + (count.checks[check]?.strongFlags ?? 0), 0);
  return { sentences, all: round(perLetter(flags, sentences)), main: round(perLetter(strong, sentences)) };
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** The errors of the present reading, each with its outcome in the first reading where the two can be paired. */
function paired(lang: LangCode, layer: Layer): { log: PlantedLog[]; firstCaught?: (entry: PlantedLog) => boolean; reason?: string } {
  const file = resultPath('final', lang, layer, 'planted');
  if (!existsSync(file)) return { log: [], reason: 'no record of single errors' };
  const log = JSON.parse(readFileSync(file, 'utf8')) as PlantedLog[];
  if (lang === 'ckb') return { log, reason: "the language code changed from 'ku' to 'ckb', which changes the seeds" };
  const misses = firstMisses[`${lang}/${layer}`];
  const before = firstResult(lang, layer);
  if (!misses || !before) return { log, reason: 'no first reading' };
  // The same errors must have been planted, kind by kind.
  for (const kind of FIRST_KINDS) {
    const then = before.errors.filter(({ error }) => error === kind).reduce((sum, { planted }) => sum + planted, 0);
    const now = log.filter(({ error }) => error === kind).length;
    if (then !== now) return { log, reason: `${kind}: ${then} planted then, ${now} now` };
  }
  const missed = new Map<string, number>();
  for (const miss of misses) missed.set(keyOf(...miss), (missed.get(keyOf(...miss)) ?? 0) + 1);
  const planted = new Set(log.map(({ error, side, document, units, from, to }) => keyOf(error, side, document, units[0]!, from, to)));
  const lost = [...missed.keys()].filter((key) => !planted.has(key));
  if (lost.length > 0) return { log, reason: `${lost.length} misses of the first reading are not planted now` };
  return {
    log,
    firstCaught: ({ error, side, document, units, from, to }) => !missed.has(keyOf(error, side, document, units[0]!, from, to)),
  };
}

function compare(lang: LangCode, layer: Layer, now: LanguageResult) {
  const then = firstResult(lang, layer);
  const { log, firstCaught, reason } = paired(lang, layer);
  return now.checks.flatMap((check) => {
    // With the English version at hand only these two checks work differently.
    if (layer === 'back-translation' && check !== 'negation' && check !== 'passage') return [];
    const errorsNow = now.errors.filter((count) => count.check === check);
    const firstKinds = errorsNow.filter(({ error }) => FIRST_KINDS.has(error));
    const sinceKinds = errorsNow.filter(({ error }) => !FIRST_KINDS.has(error));
    const sameLog = log.filter(({ error }) => FIRST_KINDS.has(error) && firstKinds.some((count) => count.error === error));
    const labels = sameLog.filter(({ label }) => label);
    const pairs = firstCaught && sameLog.map((entry) => [firstCaught(entry), entry.caught] as const);
    const count = (test: (pair: readonly [boolean, boolean]) => boolean): number => pairs?.filter(test).length ?? 0;
    const thenErrors = then?.errors.filter((count) => count.check === check) ?? [];
    return [{
      lang, layer, check,
      falseFlagsIn40: {
        first: then && then.checks.includes(check) ? flagsOf(then, check) : null,
        second: flagsOf(now, check),
      },
      first: then ? add(thenErrors) : null,
      second: add(firstKinds),
      secondWithoutLabels: add(firstKinds.filter(({ label }) => !label)),
      ...(firstCaught ? {
        firstWithoutLabels: { planted: sameLog.length - labels.length, caught: sameLog.filter((entry) => !entry.label && firstCaught(entry)).length },
      } : {}),
      labels: {
        planted: labels.length,
        caughtSecond: labels.filter(({ caught }) => caught).length,
        ...(firstCaught ? { caughtFirst: labels.filter(firstCaught).length } : {}),
      },
      paired: pairs
        ? { errors: pairs.length, both: count(([a, b]) => a && b), firstOnly: count(([a, b]) => a && !b), secondOnly: count(([a, b]) => !a && b), neither: count(([a, b]) => !a && !b) }
        : { unavailable: reason },
      kinds: [...new Set(firstKinds.map(({ error }) => error))].map((error) => ({
        error,
        first: then ? add(then.errors.filter((count) => count.error === error && count.check === check)) : null,
        second: add(firstKinds.filter((count) => count.error === error)),
        labels: sameLog.filter((entry) => entry.error === error && entry.label).length,
      })),
      since: SINCE.flatMap(({ id }) => {
        const same = sinceKinds.filter(({ error }) => error === id);
        if (same.length === 0) return [];
        const unlabelled = same.filter(({ label }) => !label);
        return [{
          error: id,
          ...add(unlabelled),
          noted: unlabelled.reduce((sum, { noted }) => sum + (noted ?? 0), 0),
          labels: add(same.filter(({ label }) => label)).planted,
        }];
      }),
    }];
  });
}

const rows = BENCH_LANGUAGES.flatMap(({ lang }) =>
  LAYERS.flatMap((layer) => {
    const now = savedResult('final', lang, layer);
    return now ? compare(lang, layer, now) : [];
  }),
);
const rewrites = savedResult('final', 'en', 'rules');

writeFileSync(
  resolve(root, 'bench/data/rerun-0.2.0.json'),
  `${JSON.stringify({
    about:
      `The final split read a second time, with the rules of version ${ENGINE_VERSION}, beside the first reading with version 0.1.0 (${first.generated}). ` +
      'The second reading is a second use of the same text. "first" and "second" count the kinds of error planted in both readings, list labels included, as published in 0.1.0; ' +
      '"secondWithoutLabels" and "firstWithoutLabels" leave out errors that fell in a list label, a distinction drawn after the first reading. ' +
      '"paired" sets each error beside the same error in the first reading. "since" counts the kinds of error planted since 0.2.0, list labels left out. ' +
      'False flags are findings on intact text in 40 sentences: "all" counts every finding, "main" the strong ones only.',
    engine: { first: first.engine, second: rewrites?.engine ?? null },
    most: rows.length > 0 ? savedResult('final', 'es', 'rules')?.most ?? null : null,
    translation: rows,
    rewrites: rewrites ? compare('en', 'rules', rewrites).map((row) => ({ ...row, set: 'light' })) : [],
  }, null, 1)}\n`,
);
console.log(`bench/data/rerun-0.2.0.json: ${rows.length} rows`);
