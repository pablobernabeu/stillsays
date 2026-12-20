/**
 * Scores files of answers against key.json. A planted error counts as caught
 * when one of the places listed quotes a sentence that holds it. Everything
 * else that was listed is counted too, for a person to read, because the
 * published translations contain real mistakes of their own.
 *
 *   node bench/chatbot/score.ts                       every answers-*.json in this folder
 *   node bench/chatbot/score.ts answers-other.json    one file
 *
 * scores.json gets the counts for each pair and none of the text.
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { wilson } from '../statistics.ts';
import { folder, pointsTo, type AnswerFile, type KeyFile, type Task, type TaskFile } from './items.ts';

const load = <T>(file: string): T => JSON.parse(readFileSync(resolve(folder, file), 'utf8')) as T;

/** The use of the files written before their use was recorded in them. Both answered blind. */
const EARLIER_USES: Record<string, string> = {
  'answers-stillsays-0.1.0.json': 'blind: the pairs were new to the rules',
  'answers-claude-sonnet-5-5.json': 'blind: the pairs were new to the model',
};

interface PairScore {
  id: string;
  lang: string;
  /** The planted error, or null for an intact pair. */
  error: string | null;
  caught: boolean;
  /** Places listed that do not hold the planted error. */
  otherPlaces: number;
}

export interface Score {
  /** The file of answers that was scored. */
  file: string;
  by: string;
  date: string;
  settings?: string;
  /** Whether the pairs were new to the system, as its file of answers says. */
  use?: string;
  withError: number;
  caught: number;
  intact: number;
  intactFlagged: number;
  otherPlaces: number;
  /** Pairs without an answer. They count as missed. */
  unanswered: string[];
  pairs: PairScore[];
}

export function scoreAnswers(name: string, file: AnswerFile, tasks: readonly Task[], { key }: KeyFile): Score {
  const given = new Map(file.answers.map(({ id, differences }) => [id, differences]));
  const pairs = key.map(({ id, planted }): PairScore => {
    const task = tasks.find((candidate) => candidate.id === id)!;
    const places = given.get(id) ?? [];
    const right = planted ? places.filter((place) => pointsTo(place, planted, task)) : [];
    return { id, lang: task.lang, error: planted?.error ?? null, caught: right.length > 0, otherPlaces: places.length - right.length };
  });
  const [withError, intact] = [pairs.filter(({ error }) => error !== null), pairs.filter(({ error }) => error === null)];
  return {
    file: name, by: file.by, date: file.date, ...(file.settings ? { settings: file.settings } : {}),
    ...((file.use ?? EARLIER_USES[name]) ? { use: file.use ?? EARLIER_USES[name] } : {}),
    withError: withError.length,
    caught: withError.filter(({ caught }) => caught).length,
    intact: intact.length,
    intactFlagged: intact.filter(({ otherPlaces }) => otherPlaces > 0).length,
    otherPlaces: pairs.reduce((sum, { otherPlaces }) => sum + otherPlaces, 0),
    unanswered: key.filter(({ id }) => !given.has(id)).map(({ id }) => id),
    pairs,
  };
}

function describe({ by, use, withError, caught, intact, intactFlagged, otherPlaces, unanswered, pairs }: Score): string {
  const [low, high] = wilson(caught, withError).map((limit) => Math.round(100 * limit));
  const missed = pairs.filter((pair) => pair.error !== null && !pair.caught).map(({ id, lang, error }) => `${id} ${lang} ${error}`);
  return [
    `${by}${use ? ` (${use.split(':')[0]})` : ''}`,
    `  planted errors caught: ${caught} of ${withError} (95% interval ${low}% to ${high}%)`,
    `  intact pairs with something listed: ${intactFlagged} of ${intact}`,
    `  places listed that are not the planted error: ${otherPlaces}`,
    `  missed: ${missed.join(', ') || 'none'}`,
    ...(unanswered.length > 0 ? [`  without an answer: ${unanswered.join(', ')}`] : []),
  ].join('\n');
}

if (import.meta.main) {
  const named = process.argv.slice(2);
  const files = named.length > 0 ? named : readdirSync(folder).filter((name) => /^answers-.*\.json$/.test(name));
  const { tasks } = load<TaskFile>('tasks.json');
  const key = load<KeyFile>('key.json');
  const scores = files.map((file) => scoreAnswers(file, load<AnswerFile>(file), tasks, key));
  for (const score of scores) console.log(describe(score));
  if (named.length === 0) writeFileSync(resolve(folder, 'scores.json'), `${JSON.stringify(scores, null, 1)}\n`);
}
