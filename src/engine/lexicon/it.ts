import type { Lexicon } from './types.ts';

const UNITS = ['uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove'];
const TENS: [number, string][] = [
  [20, 'venti'], [30, 'trenta'], [40, 'quaranta'], [50, 'cinquanta'], [60, 'sessanta'],
  [70, 'settanta'], [80, 'ottanta'], [90, 'novanta'],
];

/** Italian writes 20 to 99 as one word and drops a vowel before 'uno' and 'otto'. */
function tens(): Record<number, string> {
  const words: Record<number, string> = {};
  for (const [value, ten] of TENS) {
    // 'Venti' alone may be the wind, so it stands among the loose numbers.
    if (value !== 20) words[value] = ten;
    UNITS.forEach((unit, index) => {
      const stem = /^[ou]/.test(unit) ? ten.slice(0, -1) : ten;
      const forms = [stem + unit];
      if (unit === 'uno') forms.push(`${stem}un`);
      if (unit === 'tre') forms.push(`${stem}tré`);
      words[value + index + 1] = forms.join('|');
    });
  }
  return words;
}

/** 'Centottanta', 'duemilacinquecento': hundreds and thousands are one word with what follows them. */
function largeNumbers(): Record<number, string> {
  const words: Record<number, string> = {};
  const below: [number, string][] = [
    [10, 'dieci'], [20, 'venti'], [25, 'venticinque'], [30, 'trenta'], [40, 'quaranta'], [50, 'cinquanta'], [60, 'sessanta'], [70, 'settanta'],
    [75, 'settantacinque'], [80, 'ottanta'], [90, 'novanta'],
  ];
  for (const [value, word] of below) {
    UNITS.forEach((unit, index) => {
      const hundred = index === 0 ? 'cento' : `${unit}cento`;
      words[(index + 1) * 100 + value] = value === 80 ? `${hundred}ottanta|${hundred.slice(0, -1)}ottanta` : hundred + word;
    });
    words[value * 1000] = `${word}mila`;
  }
  UNITS.forEach((unit, index) => {
    if (index === 0) return;
    words[(index + 1) * 1000] = `${unit}mila`;
    words[(index + 1) * 1000 + 500] = `${unit}milacinquecento`;
  });
  words[1500] = 'millecinquecento';
  words[100_000] = 'centomila';
  return words;
}

export const it: Lexicon = {
  lang: 'it',
  decimal: ',',
  numbers: {
    2: 'due', 3: 'tre', 4: 'quattro', 5: 'cinque', 7: 'sette', 8: 'otto', 9: 'nove',
    10: 'dieci', 11: 'undici', 12: 'dodici', 13: 'tredici', 14: 'quattordici', 15: 'quindici',
    16: 'sedici', 17: 'diciassette', 18: 'diciotto', 19: 'diciannove', ...tens(),
    200: 'duecento', 300: 'trecento', 400: 'quattrocento', 500: 'cinquecento', 600: 'seicento',
    700: 'settecento', 800: 'ottocento', 900: 'novecento', ...largeNumbers(),
  },
  looseNumbers: {
    0: 'zero|mezzanotte',
    1: "un|uno|una|un'*|primo|prima|primi|prime",
    2: 'secondo|seconda|secondi|seconde|entrambi|entrambe|ambedue|doppio|doppia|doppi|raddoppi*|paio|coppia|bi*',
    3: 'tre quarti|terzo|terza|terzi|terze|triplo|tripla|triplic*|trio',
    4: 'quarto|quarta|quarti|quarte', 5: 'quinto|quinta|quinti',
    // 'sei' is six and also 'you are'.
    6: 'mezza dozzina|semestr*|semestral*|sei|sesto|sesta',
    7: 'settimo|settima', 8: 'ottavo|ottava|ottavi', 9: 'nono|nona',
    10: 'decimo|decima|decina|decine|decennio', 11: 'undicesimo|undicesima',
    12: 'dodicenn*|dozzina|dozzine|mezzogiorno|dodicesimo|dodicesima', 13: 'tredicesimo|tredicesima|tredicenn*',
    14: 'quattordicesimo|quattordicesima|quattordicenn*|quindicina', 15: "quindicesimo|quindicesima|quindicenn*|quindicina|un quarto|quarto d'ora",
    16: 'sedicesimo|sedicenn*', 17: 'diciassettesimo|diciassettenn*', 18: 'diciottesimo|diciottenn*',
    19: 'diciannovesimo|diciannovenn*',
    20: 'venti|ventenn*|ventesimo|ventesima|ventina', 21: 'ventunesimo', 25: 'un quarto|quarto',
    30: "trentesimo|trentina|mezza|mezzo|mezz'ora|mezzora", 40: 'quarantina', 50: 'metà|mezzo|mezza|cinquantina',
    60: 'sessantina', 75: 'tre quarti',
  },
  groups: { 10: 'decennio|decenni', 12: 'dozzina|dozzine', 100: 'secolo|secoli' },
  numberJoiner: 'e',
  scales: {
    100: 'cento|centinaio|centinaia',
    1e3: 'mille|mila|migliaio|migliaia',
    1e6: 'milione|milioni',
    1e9: 'miliardo|miliardi',
    1e12: 'bilione|bilioni|trilione|trilioni',
  },
  scaleSymbols: { 1e6: 'mln|mio', 1e9: 'mld|mrd' },
  months: [
    'gennaio|gen', 'febbraio|feb', 'marzo|mar', 'aprile|apr', 'maggio|mag', 'giugno|giu', 'luglio|lug',
    'agosto|ago', 'settembre|set', 'ottobre|ott', 'novembre|nov', 'dicembre|dic',
  ],
  dateJoiner: 'di|del',
  percent: 'per cento|percento',
  currencies: 'euro|sterline|sterlina|dollari|dollaro|rupie',
  weekdays: ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato|sabati', 'domenica|domeniche'],
  looseWeekdays: ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'],
  units: {
    second: 'secondo|secondi', minute: 'minuto|minuti|min', hour: 'ora|ore', day: 'giorno|giorni|giornata|giornate',
    'working-day': 'giorno lavorativo|giorni lavorativi|giorni feriali', week: 'settimana|settimane', month: 'mese|mesi', year: 'anno|anni',
    mcg: 'microgrammo|microgrammi', mg: 'milligrammo|milligrammi', g: 'grammo|grammi', kg: 'chilo|chili|chilogrammo|chilogrammi|kg',
    ounce: 'oncia|once', lb: 'libbra|libbre', ml: 'millilitro|millilitri', l: 'litro|litri', mm: 'millimetro|millimetri',
    cm: 'centimetro|centimetri', m: 'metro|metri', km: 'chilometro|chilometri', inch: 'pollice|pollici', foot: 'piede|piedi', mile: 'miglio|miglia',
    celsius: 'gradi celsius|gradi centigradi|gradi|grado', fahrenheit: 'gradi fahrenheit|gradi|grado',
    sterling: 'sterlina|sterline', penny: 'penny|pence', euro: 'euro', cent: 'centesimo|centesimi', dollar: 'dollaro|dollari', peso: 'peso|pesos',
    rupee: 'rupia|rupie',
  },
  limits: {
    most: 'non più di|fino a|al massimo|un massimo di|massimo|meno di|inferiore a|inferiori a|sotto i|al di sotto di|non oltre',
    least: 'più di|almeno|oltre|un minimo di|minimo|non meno di|superiore a|superiori a|sopra i|al di sopra di',
    mostAfter: 'o meno|al massimo|massimo|al più tardi|o prima',
    leastAfter: 'o più|almeno|come minimo|in su|in poi|e oltre',
    until: 'entro|entro il|entro le|prima di|prima del|prima delle|fino a|fino al|fino alle|non più tardi di|non oltre|al più tardi',
    since: 'dopo|dopo il|dopo le|a partire da|a partire dal|a partire dalle|dal|dalle',
  },
  minus: 'meno',
  belowZero: 'sotto zero|sottozero|sotto lo zero',
  halves: [
    { after: 'e mezza|e mezzo', adds: 1 / 2 },
    { after: 'e un quarto', adds: 1 / 4 },
    { after: 'meno un quarto', adds: -1 / 4, clock: true },
  ],
  dayParts: { place: 'after', morning: 'di mattina|del mattino|della mattina', afternoon: 'del pomeriggio|di pomeriggio|di sera|della sera' },
  negation: {
    strong: 'non|no',
    without: 'senza',
    concord: 'mai|nessuno|nessuna|nessun|niente|nulla|né|neanche|nemmeno|neppure',
    idioms:
      "non esit*|senza esitare|non solo|non soltanto|non solamente|non appena|non più tardi di|non meno di|non più di|non oltre|senza dubbio|senza alcun dubbio|non a caso|se non altro|finché non|fino a quando non|senza precedenti|perché no|non importa|più che mai|quanto mai|come mai|nient'altro|a meno che non|a meno che ~ non",
    closing: 'o no|o meno',
    alike: 'a meno che|a meno di|incapac*',
    opposites: 'altrimenti|in caso contrario|vietat*|divieto|proibit*|esente|esenti|esentat*|facoltativ*|opzional*|volontari*|impossib*|inutil*|illegal*',
    soft:
      'gratis|gratuit*|chius*|incapac*|insufficien*|inadeguat*|incorrett*|incomplet*|inattes*|insolit*|inesisten*|insicur*|instabil*|invalid*|invisibil*|inefficac*|inattiv*|irregolar*|irrilevant*|improbabil*|sconosciut*|scompar*|disoccupa*|disaccordo|fallit*|fallir*|falliment*|manc*|neg*|rifiut*|respin*|evit*|impedi*|vieta|vietano|vietare|priv*|assen*|soltanto|solamente|unicamente|salvo|eccetto|tranne|smett*|smess*|poco|pochi|poca|poche|raramente|raro|rara|rari|troppo|invece|bensì|anziché|piuttosto|liber*|ignor*|perd*|lontano|difficil*|perso|esclus*|dubbio|indipendentemente|a prescindere|cessa|cessano|smette*|diversa da|diverso da',
  },
  abbreviations:
    'sig|sig.ra|sigg|sig.na|dott|dott.ssa|dr|prof|prof.ssa|ing|avv|geom|rag|es|p.es|ad es|art|artt|n|nn|pag|pagg|tel|ca|cfr|s|ss|spett|gent|egr|cap|comma|lett|v|vol|max|min|rif|all|on|arch',
};
