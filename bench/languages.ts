/** The languages of the evaluation and their names in the three corpora. */

import type { LangCode } from '../src/engine/types.ts';

export interface BenchLanguage {
  lang: LangCode;
  name: string;
  nativeName: string;
  /** Code in FLORES-200. NTREX-128 files are listed in `data/corpora.json`. */
  flores: string;
  /** Code in TICO-19, where the language is part of it. */
  tico?: string;
}

/**
 * Ordered by the priority of the evaluation. Kurdish is Sorani ('ckb'), which
 * is written in Arabic script. Chinese is in simplified characters and Persian
 * is the variety of Iran.
 */
export const BENCH_LANGUAGES: BenchLanguage[] = [
  { lang: 'es', name: 'Spanish', nativeName: 'español', flores: 'spa_Latn', tico: 'es-LA' },
  { lang: 'pl', name: 'Polish', nativeName: 'polski', flores: 'pol_Latn' },
  { lang: 'ar', name: 'Arabic', nativeName: 'العربية', flores: 'arb_Arab', tico: 'ar' },
  { lang: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flores: 'hin_Deva', tico: 'hi' },
  { lang: 'ur', name: 'Urdu', nativeName: 'اردو', flores: 'urd_Arab', tico: 'ur' },
  { lang: 'fr', name: 'French', nativeName: 'français', flores: 'fra_Latn', tico: 'fr' },
  { lang: 'bn', name: 'Bengali', nativeName: 'বাংলা', flores: 'ben_Beng', tico: 'bn' },
  { lang: 'ro', name: 'Romanian', nativeName: 'română', flores: 'ron_Latn' },
  { lang: 'uk', name: 'Ukrainian', nativeName: 'українська', flores: 'ukr_Cyrl' },
  { lang: 'pt', name: 'Portuguese', nativeName: 'português', flores: 'por_Latn', tico: 'pt-BR' },
  { lang: 'it', name: 'Italian', nativeName: 'italiano', flores: 'ita_Latn' },
  { lang: 'tr', name: 'Turkish', nativeName: 'Türkçe', flores: 'tur_Latn' },
  { lang: 'fa', name: 'Persian', nativeName: 'فارسی', flores: 'pes_Arab', tico: 'fa' },
  { lang: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', flores: 'guj_Gujr' },
  { lang: 'ta', name: 'Tamil', nativeName: 'தமிழ்', flores: 'tam_Taml', tico: 'ta' },
  { lang: 'bg', name: 'Bulgarian', nativeName: 'български', flores: 'bul_Cyrl' },
  { lang: 'lt', name: 'Lithuanian', nativeName: 'lietuvių', flores: 'lit_Latn' },
  { lang: 'hu', name: 'Hungarian', nativeName: 'magyar', flores: 'hun_Latn' },
  { lang: 'ru', name: 'Russian', nativeName: 'русский', flores: 'rus_Cyrl', tico: 'ru' },
  { lang: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', flores: 'vie_Latn' },
  { lang: 'sq', name: 'Albanian', nativeName: 'shqip', flores: 'als_Latn' },
  { lang: 'zh', name: 'Chinese', nativeName: '中文', flores: 'zho_Hans', tico: 'zh' },
  { lang: 'so', name: 'Somali', nativeName: 'Soomaali', flores: 'som_Latn', tico: 'so' },
  { lang: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', flores: 'pan_Guru' },
  { lang: 'ps', name: 'Pashto', nativeName: 'پښتو', flores: 'pbt_Arab', tico: 'ps' },
  { lang: 'ckb', name: 'Kurdish (Sorani)', nativeName: 'کوردی', flores: 'ckb_Arab', tico: 'ckb' },
  { lang: 'ti', name: 'Tigrinya', nativeName: 'ትግርኛ', flores: 'tir_Ethi', tico: 'ti' },
];

export function benchLanguage(lang: LangCode): BenchLanguage {
  const found = BENCH_LANGUAGES.find((entry) => entry.lang === lang);
  if (!found) throw new Error(`'${lang}' is not a language of the evaluation`);
  return found;
}
