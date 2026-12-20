import type { Lexicon } from './types.ts';

export const ro: Lexicon = {
  lang: 'ro',
  decimal: ',',
  numbers: {
    2: 'doi|două', 3: 'trei', 4: 'patru', 5: 'cinci', 6: 'șase', 7: 'șapte', 8: 'opt', 10: 'zece',
    11: 'unsprezece', 12: 'doisprezece|douăsprezece', 13: 'treisprezece', 14: 'paisprezece|patrusprezece',
    15: 'cincisprezece', 16: 'șaisprezece', 17: 'șaptesprezece', 18: 'optsprezece', 19: 'nouăsprezece',
    20: 'douăzeci', 30: 'treizeci', 40: 'patruzeci', 50: 'cincizeci', 60: 'șaizeci', 70: 'șaptezeci',
    80: 'optzeci', 90: 'nouăzeci',
  },
  looseNumbers: {
    0: 'zero|miezul nopții',
    1: 'un|o|unu|una|unul|prim|prima|primul|primii|primele|întâi|întâia',
    2: 'doilea|doua|secund*|ambii|ambele|ambilor|amândoi|amândouă|dublu|dublă|dubl*|pereche|cuplu|bi*',
    3: 'trei sferturi|treilea|treia|treime|treimi|triplu|triplă|tripl*|trio',
    4: 'patrulea|patra|sfert|sferturi|pătrime', 5: 'cincilea|cincea|cincime',
    6: 'jumătate de duzină|semestr*|semestrial*|șaselea|șasea', 7: 'șaptelea|șaptea', 8: 'optulea|opta|optimi',
    // 'nouă' is nine, 'new' and 'to us'.
    9: 'nouă|nouălea|noua', 10: 'zecelea|zecea|zecime|deceniu|deceniul|zeci', 12: 'duzină|duzini|prânz|amiază',
    14: 'paisprezecelea', 15: 'cincisprezecelea|un sfert', 25: 'un sfert|sfert', 30: 'jumătate|jumătate de oră',
    50: 'jumătate|jumătatea|jumătăți', 75: 'trei sferturi',
  },
  groups: { 10: 'deceniu|decenii', 12: 'duzină|duzini', 100: 'secol|secole' },
  numberJoiner: 'și',
  scales: {
    100: 'sută|sute',
    1e3: 'mie|mii',
    1e6: 'milion|milioane',
    1e9: 'miliard|miliarde',
    1e12: 'trilion|trilioane',
  },
  scaleSymbols: { 1e6: 'mil|mln', 1e9: 'mld' },
  months: [
    'ianuarie|ian', 'februarie|feb', 'martie', 'aprilie|apr', 'mai', 'iunie|iun', 'iulie|iul', 'august|aug',
    'septembrie|sept', 'octombrie|oct', 'noiembrie|nov', 'decembrie|dec',
  ],
  // 'mai' also means 'more' and 'still'.
  ambiguousMonths: [5],
  dateJoiner: 'a|din|al',
  percent: 'la sută|procente',
  currencies: 'euro|lire|liră|dolari|dolar|lei|leu|rupii',
  weekdays: ['', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă|sâmbăta', 'duminică|duminica'],
  // 'luni' is also 'months'.
  looseWeekdays: ['luni', '', 'mie', '', 'vin', 'sâm', 'dum'],
  units: {
    second: 'secundă|secunde', minute: 'minut|minute|min', hour: 'oră|ore', day: 'zi|zile', 'working-day': 'zi lucrătoare|zile lucrătoare',
    week: 'săptămână|săptămâni', month: 'lună|luni', year: 'an|ani',
    mcg: 'microgram|micrograme', mg: 'miligram|miligrame', g: 'gram|grame', kg: 'kilogram|kilograme|kile', lb: 'livră|livre',
    ml: 'mililitru|mililitri', l: 'litru|litri', mm: 'milimetru|milimetri', cm: 'centimetru|centimetri', m: 'metru|metri',
    km: 'kilometru|kilometri', foot: 'picior|picioare', mile: 'milă|mile',
    celsius: 'grade celsius|grade|grad', fahrenheit: 'grade fahrenheit|grade|grad',
    sterling: 'liră|lire|lire sterline', euro: 'euro', cent: 'cent|cenți', dollar: 'dolar|dolari', leu: 'leu|lei', rupee: 'rupie|rupii',
  },
  limits: {
    most: 'nu mai mult de|până la|cel mult|maximum|maxim|un maximum de|mai puțin de|sub|mai mic de|mai mici de',
    least: 'mai mult de|cel puțin|peste|minimum|minim|un minimum de|nu mai puțin de|mai mare de|mai mari de',
    mostAfter: 'sau mai puțin|sau mai puține|cel mult|cel târziu|maximum|maxim',
    leastAfter: 'sau mai mult|sau mai multe|cel puțin|minimum|minim',
    until: 'până la|până pe|până în|înainte de|cel târziu|nu mai târziu de',
    since: 'după|începând cu|începând din|de la|din|mai târziu de',
  },
  minus: 'minus',
  belowZero: 'sub zero',
  halves: [
    { after: 'și jumătate', adds: 1 / 2 },
    { after: 'și un sfert', adds: 1 / 4 },
    { after: 'fără un sfert', adds: -1 / 4, clock: true },
  ],
  dayParts: { place: 'after', morning: 'dimineața', afternoon: 'după-amiaza|după-amiază|după masa|seara' },
  negation: {
    strong: 'nu|n-*',
    without: 'fără',
    concord:
      'nimeni|nimic|nimănui|niciun|nicio|nici|niciodată|niciunul|niciuna|niciunui|niciunei|nicăieri|deloc',
    idioms:
      'nu ezit*|fără ezitare|nu numai|nu doar|nu mai mult de|nu mai puțin de|nu mai târziu de|fără îndoială|fără obstacole|până nu|nu contează|fără precedent|de ce nu|nici mai mult nici mai puțin',
    closing: 'sau nu|ori nu',
    alike: 'incapabil*',
    opposites: 'în caz contrar|altfel|interzis*|scutit*|scutiț*|opțional*|facultativ*|voluntar*|imposibil*|inutil*|nelegal*|ilegal*',
    soft:
      'gratuit*|închis*|închide|incapabil*|insuficien*|inadecvat*|incorect*|incomplet*|neașteptat*|neobișnuit*|nesigur*|necunoscut*|neclar*|neautorizat*|neregul*|nereuși*|nemulțumi*|neplăcut*|nevinovat*|nefericit*|neînțeleg*|nepotrivit*|invizibil*|ineficien*|inactiv*|improbabil*|dispăr*|dispar*|șomaj*|dezacord*|eșu*|eșec*|lips*|neg*|respin*|refuz*|evit*|împiedic*|preveni*|interzice*|absen*|abia|numai|cu excepția|excepți*|în afară|puțini|puțină|puține|rar|rareori|în loc|ci|liber*|ignor*|încă|pierd*|pierdut*|contra|departe|dificil*|greu|opri*|dincolo|indiferent',
  },
  abbreviations:
    'dl|dna|dr|prof|str|nr|art|alin|lit|tel|pag|ex|de ex|bd|bl|sc|ap|et|jud|loc|mun|ing|av|lt|col|gen|cca|aprox|max|min|vol|sf',
};
