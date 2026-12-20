/**
 * Runs the engine on the same 60 pairs, read from plain text as the page reads
 * a paste, with the English version that the page would make. Findings that
 * the release rule leaves out are left out here too. The answers go to
 * answers-stillsays-<version>.json.
 *
 * The answers of version 0.1.0 were given blind. Later versions were written
 * after those answers had been scored, so their answers are a second use of
 * the same pairs. One general fault behind a miss of 0.1.0, a 'will' that
 * became 'may', was addressed for 0.2.0.
 *
 *   node bench/chatbot/engine.ts
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compare, ENGINE_VERSION, segment } from '../../src/engine/index.ts';
import type { Comparison, Finding, LangCode } from '../../src/engine/types.ts';
import { readText } from '../../src/readers/index.ts';
import { root } from '../../scripts/models.ts';
import type { DetailedEvidence, DetailedStatus } from '../evidence.ts';
import { engineChecksum } from '../results.ts';
import { openTranslator, type Translator } from '../translations.ts';
import { folder, type AnswerFile, type Difference, type Task, type TaskFile } from './items.ts';

const { tasks } = JSON.parse(readFileSync(resolve(folder, 'tasks.json'), 'utf8')) as TaskFile;
const evidencePath = resolve(root, 'public/evidence.json');
if (!existsSync(evidencePath)) throw new Error('public/evidence.json says which checks are shown. Run node bench/report.ts first.');
const { languages } = JSON.parse(readFileSync(evidencePath, 'utf8')) as DetailedEvidence;

function isShown({ check, basis, strength }: Finding, status: DetailedStatus | undefined): boolean {
  const shown = strength === 'strong' ? status?.display : status?.weakDisplay;
  return shown?.[check]?.[basis] !== 'off';
}

function read({ lang, mode, original, other }: Task, translator: Translator | undefined): Comparison {
  const [first, second] = [readText(original, 'en'), readText(other, lang)];
  if (!translator) return compare(first, second, { mode });
  const sentences = segment(second).map(({ text }) => translator.translate(text));
  return compare(first, second, { mode, backTranslation: { side: 'other', sentences } });
}

function differenceOf(comparison: Comparison, finding: Finding): Difference {
  const pair = comparison.pairs[finding.pair]!;
  const quote = (side: 'original' | 'other'): string => pair[side].map((id) => comparison[side][id]!.text).join(' ');
  return {
    original: quote('original'), other: quote('other'),
    reason: `${finding.check} ${finding.change}, ${finding.strength === 'strong' ? 'main finding' : 'hint'}`,
  };
}

const answers: AnswerFile['answers'] = [];
for (const lang of new Set<LangCode>(tasks.map((task) => task.lang))) {
  const translator = lang === 'en' ? undefined : await openTranslator(lang);
  const status = languages.find((language) => language.lang === lang);
  const mine = tasks.filter((candidate) => candidate.lang === lang);
  await translator?.ensure(mine.flatMap(({ other }) => segment(readText(other, lang)).map(({ text }) => text)));
  for (const task of mine) {
    const comparison = read(task, translator);
    const differences = comparison.findings.filter((finding) => isShown(finding, status)).map((finding) => differenceOf(comparison, finding));
    answers.push({ id: task.id, differences });
  }
  await translator?.close();
}
answers.sort((a, b) => a.id.localeCompare(b.id));
const file: AnswerFile = {
  by: `StillSays ${ENGINE_VERSION}`,
  date: new Date().toISOString().slice(0, 10),
  settings: `rules ${engineChecksum()}, with the English version made by the translation model of the page`,
  // Only 0.1.0 answered blind, and its answers are kept in answers-stillsays-0.1.0.json.
  use: "second use: the rules were changed after the answers of 0.1.0 had been scored, and one general fault behind a miss of 0.1.0, a 'will' that became 'may', was addressed",
  answers,
};
writeFileSync(resolve(folder, `answers-stillsays-${ENGINE_VERSION}.json`), `${JSON.stringify(file, null, 1)}\n`);
console.log(`${answers.length} pairs read, ${answers.filter(({ differences }) => differences.length > 0).length} with a finding`);
