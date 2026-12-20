/**
 * Languages with months and multipliers only. They let the number and date
 * checks read '3 ਮਿਲੀਅਨ' or '4 Sebtembar'. Nothing here is complete enough for
 * number words or negation.
 */
import type { Lexicon } from './types.ts';

export const so: Lexicon = {
  lang: 'so',
  decimal: '.',
  looseNumbers: {
    1: 'hal|kow|mid|koowaad|kowaad|hore', 2: 'labo|laba|labada|labaad|labadooda', 3: 'saddex|sadex|seddex|saddexaad|sadexaad|saddexda', 4: 'afar|afraad|rubuc',
    5: 'shan|shanaad', 6: 'lix|lixaad', 7: 'toddoba|toddobo|todobo|todoba|toddobaad', 8: 'siddeed|sideed|sideedaad', 9: 'sagaal|sagaalaad',
    10: 'toban|tobnaad|toban*', 20: 'labaatan', 30: 'soddon', 40: 'afartan', 50: 'konton|nus|badh|bar', 60: 'lixdan',
    70: 'toddobaatan', 80: 'siddeetan', 90: 'sagaashan',
  },
  scales: {
    100: 'boqol|boqolaal',
    1e3: 'kun|kumannaan|kumanaan',
    1e6: 'milyan|milyuun|malyan|malyuun|milyan oo|million',
    1e9: 'bilyan|bilyuun|balyan|billion',
    1e12: 'tirilyan|trillion',
  },
  months: [
    'janaayo|jannaayo|janawari|january', 'febraayo|feberweri|feberwari|february', 'maarso|maarj|march', 'abriil|april|abril',
    'maajo|meey|may', 'juunyo|juun|june|juunyoo', 'luulyo|luuliyo|luuliyada|julaay|july', 'ogosto|agoosto|ogos|august|agosto',
    'sebtembar|sebteembar|september|setembar|sebtember', 'oktoobar|oktoobarta|oktoobartii|october|oktober|oktoober', 'nofembar|november|noofembar|nofeembar',
    'disembar|december|desembar|diseembar|diisambar',
  ],
  ambiguousMonths: [5],
  percent: 'boqolkiiba|boqolkiba|boqolkii',
  currencies: 'doolar|dollar|giniy|yuuro',
};

export const pa: Lexicon = {
  lang: 'pa',
  decimal: '.',
  looseNumbers: {
    1: 'ਇੱਕ|ਇਕ|ਪਹਿਲਾ|ਪਹਿਲੀ|ਪਹਿਲੇ', 2: 'ਦੋ|ਦੋਵੇਂ|ਦੋਨੋਂ|ਦੋਹਾਂ|ਦੂਜਾ|ਦੂਜੀ|ਦੂਜੇ|ਦੂਸਰਾ|ਦੂਸਰੇ|ਦੂਸਰੀ|ਦੁੱਗਣਾ', 3: 'ਤਿੰਨ|ਤੀਜਾ|ਤੀਜੀ|ਤੀਜੇ|ਤੀਸਰੇ|ਤੀਸਰੀ|ਤਿਹਾਈ',
    4: 'ਚਾਰ|ਚੌਥਾ|ਚੌਥੀ|ਚੌਥੇ|ਚੌਥਾਈ', 5: 'ਪੰਜ|ਪੰਜਵਾਂ|ਪੰਜਵੀਂ|ਪੰਜਵੇਂ', 6: 'ਛੇ|ਛੇਵਾਂ|ਛੇਵੀਂ|ਛੇਵੇਂ', 7: 'ਸੱਤ|ਸੱਤਵਾਂ|ਸੱਤਵੀਂ', 8: 'ਅੱਠ|ਅੱਠਵਾਂ|ਅੱਠਵੀਂ',
    9: 'ਨੌਂ|ਨੌ|ਨੌਵਾਂ', 10: 'ਦਸ|ਦੱਸ|ਦਸਵਾਂ|ਦਸਵੀਂ|ਦਹਾਕੇ|ਦਹਾਕਾ', 11: 'ਗਿਆਰਾਂ', 12: 'ਬਾਰਾਂ|ਦਰਜਨ|ਦੁਪਹਿਰ', 15: 'ਪੰਦਰਾਂ', 20: 'ਵੀਹ', 30: 'ਤੀਹ',
    40: 'ਚਾਲੀ', 50: 'ਪੰਜਾਹ|ਅੱਧਾ|ਅੱਧੇ|ਅੱਧੀ', 60: 'ਸੱਠ', 70: 'ਸੱਤਰ', 80: 'ਅੱਸੀ', 90: 'ਨੱਬੇ',
  },
  scales: {
    100: 'ਸੌ|ਸੈਂਕੜੇ|ਸੈਂਕੜਿਆਂ',
    1e3: 'ਹਜ਼ਾਰ|ਹਜ਼ਾਰਾਂ',
    1e5: 'ਲੱਖ|ਲੱਖਾਂ',
    1e6: 'ਮਿਲੀਅਨ',
    1e7: 'ਕਰੋੜ|ਕਰੋੜਾਂ',
    1e9: 'ਅਰਬ|ਬਿਲੀਅਨ',
    1e12: 'ਟ੍ਰਿਲੀਅਨ|ਟਰਿਲੀਅਨ',
  },
  months: [
    'ਜਨਵਰੀ', 'ਫਰਵਰੀ', 'ਮਾਰਚ', 'ਅਪ੍ਰੈਲ|ਅਪਰੈਲ', 'ਮਈ', 'ਜੂਨ', 'ਜੁਲਾਈ', 'ਅਗਸਤ', 'ਸਤੰਬਰ|ਸਿਤੰਬਰ', 'ਅਕਤੂਬਰ', 'ਨਵੰਬਰ', 'ਦਸੰਬਰ|ਦਿਸੰਬਰ',
  ],
  ambiguousMonths: [3],
  percent: 'ਪ੍ਰਤੀਸ਼ਤ|ਫੀਸਦੀ|ਫ਼ੀਸਦੀ|ਪ੍ਰਤਿਸ਼ਤ',
  currencies: 'ਰੁਪਏ|ਪਾਊਂਡ|ਪੌਂਡ|ਯੂਰੋ|ਡਾਲਰ',
  abbreviations: 'ਡਾ|ਪ੍ਰੋ|ਨੰ|ਸ',
};
