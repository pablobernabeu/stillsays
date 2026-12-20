/** The documents of one language in one split, ready for planting. */

import type { LangCode } from '../src/engine/types.ts';
import { corpusRows, wmtRows, type Row } from './corpora.ts';
import { groupRows, pairDocument, type PairedDocument } from './documents.ts';
import { splitOf, type Split } from './splits.ts';

export interface Material {
  rows: Row[];
  documents: PairedDocument[];
  /** Rows of TICO-19 in this split that were left out as unrelated. */
  unrelated: number;
}

export async function materialFor(lang: LangCode, split: Split): Promise<Material> {
  // WMT24++ is read for its own split only, so that no other run can touch it.
  const { rows: all, unrelated } = split === 'confirmation' ? { rows: await wmtRows(lang), unrelated: [] } : await corpusRows(lang);
  const rows = all.filter((row) => splitOf(row) === split);
  const groups = groupRows(rows);
  return {
    rows: groups.flat(),
    // The layout depends on the rows only, so it is the same in every language.
    documents: groups.map((group) => pairDocument(group, `${group[0]!.corpus}/${group[0]!.part}/${group[0]!.number}`)),
    unrelated: unrelated.filter((row) => splitOf(row) === split).length,
  };
}
