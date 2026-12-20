import type { LangCode } from './types.ts';

/** Frequent short words that rarely appear in the other languages listed. */
const FREQUENT: Record<LangCode, string> = {
  en: 'the of and to is you for that with are be this your on have will not from or by at it we they was an has their which',
  es: 'el los las y del que una con por para su se es más como pero está sus este si muy también hay usted ser',
  pt: 'o os as e do da dos das que uma com não para seu sua se é mais como mas está são em no na você também ao pelo pela',
  fr: "le les des et du que une dans est pour qui pas sur vous votre avec ce au par plus sont ne nous ou cette aux être",
  it: 'il gli di e del della che una per non è con si sono più come nel alla dei delle anche questo suo ma lo le può deve prima dopo fino',
  ro: 'și de la în cu nu pe care este sunt un o din pentru mai sau că dacă fi vă după să ai al ale prin',
  pl: 'i w z na nie się do jest to że o jak są przez dla ich czy oraz po lub od za tym może być który',
  tr: 've bir bu için ile olarak da de daha çok olan gibi en ne ya veya sonra kadar var değil olduğu önce ancak lütfen',
  de: 'der die das und ist nicht sie zu den mit von ein eine auf für im dem sich des auch werden oder wird bei',
  nl: 'de het een en van is niet dat op te voor met zijn u aan er om ook als bij naar door wordt',
  so: 'iyo ka ku waa in oo ay la uu soo ah waxaa aan ama kale si uga ugu inuu marka',
  cy: 'yn y a i ar o yr mae ei gan ac eich gyda bod wedi am ond ni chi nad',
  sq: 'dhe të në për një me që është nuk nga do si ka se kjo më i e',
  lt: 'ir yra kad su į iš ar bus jūsų tai kaip ne dėl nuo jei',
  hu: 'a az és hogy nem egy is van meg ez ha vagy el már csak',
  vi: 'và của là có không được cho các một với người trong này bạn để',
  id: 'dan yang di dengan untuk tidak ini dari anda atau pada itu adalah akan dalam',
  tl: 'ang ng sa na mga ay at hindi para kung may ito ka ko',
};

const frequentWords = new Map<string, LangCode[]>();
for (const [lang, words] of Object.entries(FREQUENT)) {
  for (const word of words.split(' ')) frequentWords.set(word, [...(frequentWords.get(word) ?? []), lang]);
}

function count(text: string, pattern: RegExp): number {
  return (text.match(pattern) ?? []).length;
}

/** Picks between languages of one script by letters that only some of them use. */
function arabicScript(text: string): LangCode {
  if (count(text, /[ێۆڕڵ]/gu) > 0) return 'ckb';
  if (count(text, /[ټډړښځڅږڼېۍ]/gu) > 0) return 'ps';
  if (count(text, /[ٹڈڑںےہھ]/gu) > 0) return 'ur';
  return count(text, /[پچژگکی]/gu) > count(text, /[يكةى]/gu) ? 'fa' : 'ar';
}

function cyrillic(text: string): LangCode {
  if (count(text, /[іїєґ]/giu) > 0) return 'uk';
  if (count(text, /[љњџђћј]/giu) > 0) return 'sr';
  return count(text, /[ыэё]/giu) > 0 ? 'ru' : 'bg';
}

function latin(text: string): LangCode | undefined {
  const scores = new Map<LangCode, number>();
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  let known = 0;
  for (const word of words) {
    const langs = frequentWords.get(word);
    if (!langs) continue;
    known += 1;
    for (const lang of langs) scores.set(lang, (scores.get(lang) ?? 0) + 1 / langs.length);
  }
  const marks: [LangCode, RegExp][] = [
    ['es', /[ñ¿¡]/giu], ['pt', /[ãõ]/giu], ['fr', /[êœùû]|\b[ldnsc]['’]/giu], ['pl', /[ąęłśźżń]/giu], ['ro', /[ășțşţ]/giu],
    ['it', /[òì]/giu], ['tr', /[ğış]/gu], ['de', /[äß]/giu], ['vi', /[ơưđạảấầẩẫậắằẳẵặẹẻẽếềểễệ]/giu], ['hu', /[őű]/giu], ['lt', /[ėįųū]/giu],
  ];
  for (const [lang, pattern] of marks) scores.set(lang, (scores.get(lang) ?? 0) + Math.min(6, 1.5 * count(text, pattern)));
  const ranked = [...scores].sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  if (!best || best[1] < 2) return undefined;
  // Short or mixed text gives no clear winner, and a wrong guess costs more
  // than a question to the user.
  const margin = best[1] - (second?.[1] ?? 0);
  return margin >= 1 && (known >= 3 || best[1] >= 3) ? best[0] : undefined;
}

const SCRIPTS: [RegExp, (text: string) => LangCode | undefined][] = [
  [/\p{Script=Latin}/gu, latin],
  [/\p{Script=Arabic}/gu, arabicScript],
  [/\p{Script=Cyrillic}/gu, cyrillic],
  [/\p{Script=Devanagari}/gu, (text) => (/(?:^|\s)(?:आहे|आणि|नाही|होते)(?=\s|$|[।,.])/u.test(text) ? 'mr' : /(?:^|\s)(?:छ|छन्|गर्न|तपाईं)(?=\s|$|[।,.])/u.test(text) ? 'ne' : 'hi')],
  [/\p{Script=Bengali}/gu, () => 'bn'],
  [/\p{Script=Gurmukhi}/gu, () => 'pa'],
  [/\p{Script=Gujarati}/gu, () => 'gu'],
  [/\p{Script=Tamil}/gu, () => 'ta'],
  [/\p{Script=Telugu}/gu, () => 'te'],
  [/\p{Script=Ethiopic}/gu, (text) => (/ኣ|እዩ|ናይ/u.test(text) ? 'ti' : 'am')],
  [/\p{Script=Greek}/gu, () => 'el'],
  [/\p{Script=Hebrew}/gu, () => 'he'],
  [/\p{Script=Thai}/gu, () => 'th'],
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/gu, () => 'ja'],
  [/\p{Script=Hangul}/gu, () => 'ko'],
  [/\p{Script=Han}/gu, (text) => (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? 'ja' : 'zh')],
];

/** The likely language of a text, or undefined when the signs are too few. */
export function guessLanguage(text: string): LangCode | undefined {
  const sample = text.slice(0, 20_000).replace(/\S{1,80}@\S{1,80}|https?:\S+|www\.\S+/g, ' ');
  let best: { share: number; guess: (text: string) => LangCode | undefined } | undefined;
  for (const [script, guess] of SCRIPTS) {
    const share = count(sample, script);
    if (share > 0 && share > (best?.share ?? 0)) best = { share, guess };
  }
  return best && best.share >= 4 ? best.guess(sample) : undefined;
}
