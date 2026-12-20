/**
 * The translator as the page uses it. It is fetched with the first results,
 * since the first page has no use for it.
 */

import type { LangCode } from '../engine/types.ts';
import { canTranslate, createTranslator, modelBytes, type Translator } from '../translate/client.ts';
import { modelLock } from '../translate/models.ts';

/** One for the whole page, because each holds about 200 MB. */
export const translator: Translator = createTranslator({ baseUrl: document.baseURI });

/** What a first download of the engine and one model comes to. */
export const downloadSize = (lang: LangCode): number => (modelBytes(lang) ?? 0) + modelLock.engine.bytes;

export { canTranslate };
