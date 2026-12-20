import type { Lexicon } from './types.ts';

export const fr: Lexicon = {
  lang: 'fr',
  decimal: ',',
  numbers: {
    2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq', 6: 'six', 7: 'sept', 8: 'huit',
    10: 'dix', 11: 'onze', 12: 'douze', 13: 'treize', 14: 'quatorze', 15: 'quinze', 16: 'seize',
    17: 'dix-sept', 18: 'dix-huit', 19: 'dix-neuf', 20: 'vingt|vingts', 30: 'trente', 40: 'quarante',
    50: 'cinquante', 60: 'soixante', 70: 'soixante-dix|septante', 71: 'soixante et onze',
    72: 'soixante-douze', 73: 'soixante-treize', 74: 'soixante-quatorze', 75: 'soixante-quinze',
    76: 'soixante-seize', 77: 'soixante-dix-sept', 78: 'soixante-dix-huit', 79: 'soixante-dix-neuf',
    80: 'quatre-vingt|quatre-vingts|huitante', 90: 'quatre-vingt-dix|nonante', 91: 'quatre-vingt-onze',
    92: 'quatre-vingt-douze', 93: 'quatre-vingt-treize', 94: 'quatre-vingt-quatorze',
    95: 'quatre-vingt-quinze', 96: 'quatre-vingt-seize', 97: 'quatre-vingt-dix-sept',
    98: 'quatre-vingt-dix-huit', 99: 'quatre-vingt-dix-neuf',
  },
  looseNumbers: {
    0: 'zéro|minuit',
    1: 'un|une|premier|première|premiers|premières',
    2: 'quinzaine|deuxième|deuxièmes|second|seconde|secondes|double|doubles|doubl*|paire|couple|bi*',
    3: 'trois quarts|troisième|troisièmes|tiers|triple|tripl*|trio', 4: 'quatrième|quart|quarts|trimestre',
    5: 'cinquième|cinquièmes', 6: 'demi-douzaine|semestr*|sixième', 7: 'septième', 8: 'huitième|huitièmes',
    // 'neuf' is nine and also 'new'.
    9: 'neuf|neuvième',
    10: 'dixième|dizaine|dizaines|décennie', 11: 'onzième', 12: 'douzième|douzaine|douzaines|midi',
    13: 'treizième', 14: 'quatorzième|quinzaine', 15: "quinzième|quinzaine|quart|quart d'heure",
    16: 'seizième', 17: 'dix-septième', 18: 'dix-huitième', 19: 'dix-neuvième', 20: 'vingtième|vingtaine',
    21: 'vingt et unième', 25: 'quart|un quart', 30: 'trentième|trentaine|demie|demi-heure', 40: 'quarantaine',
    50: 'moitié|demi|demie|demis|cinquantaine', 60: 'soixantaine', 75: 'trois quarts',
  },
  groups: { 10: 'décennie|décennies', 12: 'douzaine|douzaines', 100: 'siècle|siècles' },
  numberJoiner: 'et',
  scales: {
    100: 'cent|cents|centaine|centaines',
    1e3: 'mille|millier|milliers',
    1e6: 'million|millions',
    1e9: 'milliard|milliards',
    1e12: 'billion|billions',
  },
  scaleSymbols: { 1e6: 'm|mio', 1e9: 'md|mds|mrd' },
  months: [
    'janvier|janv', 'février|févr|fév', 'mars', 'avril|avr', 'mai', 'juin', 'juillet|juil', 'août|aout',
    'septembre|sept', 'octobre|oct', 'novembre|nov', 'décembre|déc',
  ],
  dateJoiner: 'de|du',
  percent: 'pour cent|pourcent',
  currencies: 'euros|euro|livres|livre|dollars|dollar|roupies|francs|centimes',
  weekdays: ['lundi|lundis', 'mardi|mardis', 'mercredi|mercredis', 'jeudi|jeudis', 'vendredi|vendredis', 'samedi|samedis', 'dimanche|dimanches'],
  looseWeekdays: ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'],
  units: {
    second: 'seconde|secondes', minute: 'minute|minutes|min|mn', hour: 'heure|heures', day: 'jour|jours|journée|journées',
    'working-day': 'jour ouvrable|jours ouvrables|jour ouvré|jours ouvrés', week: 'semaine|semaines', month: 'mois', year: 'an|ans|année|années',
    mcg: 'microgramme|microgrammes', mg: 'milligramme|milligrammes', g: 'gramme|grammes', kg: 'kilo|kilos|kilogramme|kilogrammes',
    ounce: 'once|onces', lb: 'livre|livres', ml: 'millilitre|millilitres', l: 'litre|litres', mm: 'millimètre|millimètres',
    cm: 'centimètre|centimètres', m: 'mètre|mètres', km: 'kilomètre|kilomètres', inch: 'pouce|pouces', foot: 'pied|pieds', mile: 'mile|miles|mille|milles',
    celsius: 'degrés celsius|degrés|degré', fahrenheit: 'degrés fahrenheit|degrés|degré',
    sterling: 'livre|livres|livres sterling', penny: 'penny|pence', euro: 'euro|euros', cent: 'centime|centimes', dollar: 'dollar|dollars',
    peso: 'peso|pesos', rupee: 'roupie|roupies',
  },
  limits: {
    most:
      "pas plus de|pas plus d'|jusqu'à|au maximum|un maximum de|maximum|moins de|moins d'|au plus|tout au plus|inférieur à|inférieure à|inférieurs à|au-dessous de|en dessous de",
    least:
      "plus de|plus d'|au moins|au minimum|un minimum de|minimum|pas moins de|supérieur à|supérieure à|supérieurs à|au-dessus de|au-delà de",
    mostAfter: 'ou moins|au maximum|au plus|maximum|au plus tard|ou avant',
    leastAfter: 'ou plus|et plus|au moins|au minimum|ou après',
    until: "avant|avant le|jusqu'à|jusqu'au|au plus tard|au plus tard le",
    since: 'après|après le|à partir de|à partir du|à compter du|depuis|depuis le|dès|dès le',
  },
  minus: 'moins',
  belowZero: 'en dessous de zéro|au-dessous de zéro|sous zéro|négatif*|négative*',
  halves: [
    { after: 'et demie|et demi', adds: 1 / 2 },
    { after: 'et quart', adds: 1 / 4, clock: true },
    { after: 'moins le quart|moins quart', adds: -1 / 4, clock: true },
  ],
  dayParts: { place: 'after', morning: 'du matin', afternoon: "de l'après-midi|du soir" },
  negation: {
    strong: "ne|n'*|non",
    without: 'sans',
    concord: 'pas|jamais|aucun|aucune|ni|guère|nul|nulle|rien',
    idioms:
      "n'hésit*|n'hésit* pas|n'hésit* _ pas|ne pas hésiter|ne _ pas seulement|ne _ pas uniquement|n'* pas seulement|n'* pas uniquement|sans hésiter|non seulement|pas seulement|sans doute|sans aucun doute|n'importe|pas moins de|pas plus de|pas plus tard|sans cesse|sans précédent|pourquoi pas|pas à pas|premier pas|n'est-ce pas|non loin|ne _ que|ne _ qu'*|non plus que|non loin de|sans égal|ne cesse*|grand pas|sans abri*|avant que ~ ne|à moins que ~ ne|ne _ _ que|ne _ _ qu'*|n'* que|n'* qu'*|n'* _ que|n'* _ qu'*|n'* _ _ que|n'* _ _ qu'*",
    closing: 'ou non|ou pas',
    alike: 'à moins que|à moins de|incapable*',
    opposites: 'sinon|dans le cas contraire|interdit*|exempt*|exonér*|facultati*|volontaire*|impossib*|inutile*|invalide*|illégal*',
    soft:
      'gratuit*|fermé*|ferme|incapa*|insuffisan*|inadéquat*|incorrect*|incomplet*|inattendu*|inhabituel*|inexistan*|inconnu*|instab*|invisible*|inefficac*|inactif*|irréguli*|improbable*|disparu*|disparaî*|chômage|désaccord*|manqu*|refus*|nég*|évit*|empêch*|interdire|interdiction*|interdis*|absen*|dépourvu*|faute|seul*|uniquement|sauf|excepté|hormis|peu|rarement|rare|rares|trop|plutôt|au lieu|rejet*|cess*|arrêt*|échou*|échec*|libre*|ignor*|encore|perdu*|perdre|perte*|loin|difficile*|difficilement|à peine|au-delà|nie|nient|nier|niant|indépendamment|privé*',
  },
  abbreviations:
    'm|mm|dr|drs|pr|prof|me|p. ex|p.ex|ex|c.-à-d|cf|env|av|art|arts|n|nº|n°|tél|st|ste|max|min|réf|chap|vol|éd|bd|fig|p|pp|janv|févr|avr|juil|sept|oct|nov|déc',
};
