import type { Lexicon } from './types.ts';

export const tr: Lexicon = {
  lang: 'tr',
  decimal: ',',
  numbers: {
    2: 'iki|ikisi', 3: 'üç|üçü', 4: 'dört|dördü', 5: 'beş|beşi', 8: 'sekiz|sekizi', 9: 'dokuz|dokuzu',
    10: 'on', 11: 'onbir', 12: 'oniki', 13: 'onüç', 14: 'ondört', 15: 'onbeş', 16: 'onaltı',
    17: 'onyedi', 18: 'onsekiz', 19: 'ondokuz', 20: 'yirmi', 30: 'otuz', 40: 'kırk', 50: 'elli',
    60: 'altmış', 70: 'yetmiş', 80: 'seksen', 90: 'doksan',
  },
  looseNumbers: {
    0: 'sıfır|gece yarısı',
    1: 'bir|biri|birinci|ilk|tek',
    2: 'iki*|çift*|her iki', 3: 'üç*', 4: 'dördüncü*|çeyrek*|dört*', 5: 'beş*',
    // 'altı' is also 'below it' and 'yedi' is also 'ate'.
    6: 'yarım düzine|altı|altısı|altıncı*', 7: 'yedi|yedisi|yedinci*', 8: 'sekiz*', 9: 'dokuz*', 10: 'onuncu*',
    12: 'düzine*|öğle*', 15: 'çeyrek', 20: 'yirmi*',
    25: 'çeyrek*', 30: 'otuz*|yarım saat', 40: 'kırk*', 50: 'elli*|yarı|yarısı*|yarım',
    60: 'altmış*', 70: 'yetmiş*', 80: 'seksen*', 90: 'doksan*',
  },
  groups: { 10: 'on yıl', 12: 'düzine', 100: 'yüzyıl' },
  scales: {
    100: 'yüz|yüzlerce',
    1e3: 'bin|binlerce|binden|bine|bini',
    1e6: 'milyon*',
    1e9: 'milyar*',
    1e12: 'trilyon*',
  },
  months: [
    "ocak|ocak'*|ocakta|ocağın", "şubat|şubat'*|şubatta", "mart|mart'*|martta", "nisan|nisan'*|nisanda",
    "mayıs|mayıs'*|mayısta", "haziran|haziran'*|haziranda", "temmuz|temmuz'*|temmuzda", "ağustos|ağustos'*|ağustosta",
    "eylül|eylül'*|eylülde", "ekim|ekim'*|ekimde", "kasım|kasım'*|kasımda", "aralık|aralık'*|aralıkta",
  ],
  ambiguousMonths: [1, 10, 11, 12],
  percent: 'yüzde|yüzdesi',
  currencies: 'avro|euro|sterlin|pound|dolar|lira|tl|kuruş|rupi',
  // 'pazar' is also a market, and 'salı' begins many words.
  weekdays: [
    'pazartesi*', "salı günü|salı günleri|salı'*|salıya|salıdan", 'çarşamba*', 'perşembe*', "cuma|cuma'*|cumaya|cumadan|cumaları", 'cumartesi*',
    "pazar günü|pazar günleri|pazar'*|pazarları",
  ],
  looseWeekdays: ['pzt', 'salı', 'çar', 'per', 'cum', 'cmt', 'pazar|paz'],
  units: {
    second: 'saniye*', minute: 'dakika*|dk', hour: 'saat*', day: 'gün|günlük|günde|günden|günü|güne|günün|gündür',
    'working-day': 'iş günü|iş gününde|iş günün|iş gününden', week: 'hafta*', month: 'ay|aylık|ayda|aydan|ayı|aya|ayın|aydır',
    year: 'yıl*|yaş*|sene*', mg: 'miligram*', g: 'gram|gramlık', kg: 'kilo*', lb: 'libre|pound', ml: 'mililitre*', l: 'litre*', mm: 'milimetre*',
    cm: 'santimetre*|santim', m: 'metre*', km: 'kilometre*', foot: 'fit', mile: 'mil', celsius: 'derece*|santigrat derece',
    fahrenheit: 'derece*|fahrenhayt derece', sterling: 'sterlin*|pound', euro: 'avro|euro', cent: 'sent', dollar: 'dolar*', 'turkish-lira': 'lira*|tl',
    rupee: 'rupi*',
  },
  limits: {
    most: 'en fazla|en çok|azami',
    least: 'en az|asgari',
    untilAfter: 'kadar|önce',
    sinceAfter: 'sonra|itibaren',
  },
  minus: 'eksi',
  belowZero: 'sıfırın altında|eksi',
  halves: [
    { after: 'buçuk', adds: 1 / 2 },
    { after: 'çeyrek geçe|çeyrek geçiyor', adds: 1 / 4, clock: true },
    { after: 'çeyrek var|çeyrek kala', adds: -1 / 4, clock: true },
  ],
  dayParts: { place: 'before', morning: 'sabah', afternoon: 'öğleden sonra|akşam', night: 'gece', clock: 'saat' },
  // Turkish marks most negations inside the verb, which word lists cannot
  // follow safely, so the negation check is left to the back-translation.
  abbreviations:
    'dr|prof|doç|av|sn|vs|örn|bkz|no|tel|cad|sok|mah|apt|öğr|yrd|gör|st|sf|s|yy|alb|gen|müh|uzm|op|ltd',
};
