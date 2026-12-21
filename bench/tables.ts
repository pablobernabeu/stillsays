/** The forms in which docs/EVIDENCE.md gives shares and tables, shared by bench/report.ts and bench/real-report.ts. */

import { ENOUGH_PLANTED, wilson } from './statistics.ts';

/** A share in whole per cent. One that is not quite all or nothing must not look as if it were. `cases` must not be 0. */
export function percent(hits: number, cases: number): string {
  const rounded = Math.round((100 * hits) / cases);
  if (rounded === 100 && hits < cases) return 'over 99%';
  if (rounded === 0 && hits > 0) return 'under 1%';
  return `${rounded}%`;
}

/** The 95% interval of a share, rounded outwards: '94 to 98'. */
export function interval(hits: number, cases: number): string {
  const [low, high] = wilson(hits, cases);
  return `${Math.floor(100 * low)} to ${Math.ceil(100 * high)}`;
}

/** '96% (94 to 98), 480', with an asterisk for a small test. */
export function share(hits: number, cases: number): string {
  if (cases === 0) return '–';
  return `${percent(hits, cases)} (${interval(hits, cases)}), ${cases}${cases < ENOUGH_PLANTED ? ' *' : ''}`;
}

/** '8 of 340, 2% (1 to 5)': the count first, for figures that are quoted as counts. */
export function countShare(hits: number, cases: number): string {
  if (cases === 0) return '0 of 0';
  return `${hits.toLocaleString('en-GB')} of ${cases.toLocaleString('en-GB')}, ${percent(hits, cases)} (${interval(hits, cases)})`;
}

/** A Markdown table. The cells are written as they are, so a cell must not hold a '|' or a line break. */
export function table(head: string[], rows: string[][]): string {
  const line = (cells: string[]): string => `| ${cells.join(' | ')} |`;
  return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n');
}
