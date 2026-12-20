import type { Lexicon, ModalWords } from './types.ts';

export const en: Lexicon = {
  lang: 'en',
  decimal: '.',
  numbers: {
    2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine',
    10: 'ten', 11: 'eleven', 12: 'twelve', 13: 'thirteen', 14: 'fourteen', 15: 'fifteen',
    16: 'sixteen', 17: 'seventeen', 18: 'eighteen', 19: 'nineteen', 20: 'twenty', 30: 'thirty',
    40: 'forty|fourty', 50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety',
  },
  looseNumbers: {
    0: 'zero|nil|nought|midnight',
    1: 'one|once|first|firstly|single',
    2: 'two thirds|two fifths|second|secondly|twice|double|doubles|doubled|doubling|both|pair|couple|two*|twofold|bi-annual|fortnight',
    3: 'three quarters|third|thirds|thirdly|thrice|triple|tripled|treble|threefold|trio|trimester|trimesters|quarterly',
    4: 'fourth|fourths|quarter|quarters|quadruple',
    5: 'fifth|fifths', 6: 'half a dozen|sixth|sixths', 7: 'seventh|sevenths', 8: 'eighth|eighths', 9: 'ninth|ninths',
    10: 'tenth|tenths|decade', 11: 'eleventh', 12: 'twelfth|dozen|dozens|noon|midday|midnight',
    13: 'thirteenth', 14: 'fourteenth|fortnight|fortnightly', 15: 'fifteenth|fortnight|fortnightly|quarter of an hour', 16: 'sixteenth',
    17: 'seventeenth', 18: 'eighteenth', 19: 'nineteenth', 20: 'twentieth|twenties|score|fifth',
    25: 'quarter|quarters', 30: 'thirtieth|thirties|half an hour|half hour', 33: 'third|thirds', 40: 'fortieth|forties|two fifths',
    45: 'three quarters of an hour', 50: 'fiftieth|fifties|half|halves|halved|halving', 60: 'sixtieth|sixties|three fifths',
    66: 'two thirds', 67: 'two thirds',
    70: 'seventieth|seventies', 75: 'three quarters', 80: 'eightieth|eighties', 90: 'ninetieth|nineties',
  },
  groups: { 10: 'decade|decades', 12: 'dozen|dozens', 14: 'fortnights', 100: 'century|centuries' },
  numberJoiner: 'and',
  scales: {
    100: 'hundred|hundreds',
    1e3: 'thousand|thousands',
    1e6: 'million|millions',
    1e9: 'billion|billions',
    1e12: 'trillion|trillions',
    1e5: 'lakh|lakhs|lac',
    1e7: 'crore|crores',
  },
  scaleSymbols: { 1e3: 'k', 1e6: 'mn|mln|m', 1e9: 'bn', 1e12: 'tn' },
  months: [
    'january|jan', 'february|feb', 'march|mar', 'april|apr', 'may', 'june|jun', 'july|jul',
    'august|aug', 'september|sept|sep', 'october|oct', 'november|nov', 'december|dec',
  ],
  ambiguousMonths: [3, 5, 8],
  dateJoiner: 'of',
  percent: 'percent|per cent|percentage|pc',
  currencies: 'pounds|pound|euros|euro|dollars|dollar|rupees|rupee|pence|gbp|eur|usd',
  weekdays: [
    'monday|mondays', 'tuesday|tuesdays', 'wednesday|wednesdays', 'thursday|thursdays', 'friday|fridays', 'saturday|saturdays',
    'sunday|sundays',
  ],
  looseWeekdays: ['mon', 'tue|tues', 'wed|weds', 'thu|thur|thurs', 'fri', 'sat', 'sun'],
  units: {
    second: 'second|seconds|sec|secs', minute: 'minute|minutes|min|mins', hour: 'hour|hours|hr|hrs', day: 'day|days',
    'working-day': 'working day|working days|business day|business days', week: 'week|weeks', month: 'month|months',
    year: 'year|years|yr|yrs', mcg: 'microgram|micrograms|microgrammes', mg: 'milligram|milligrams|milligrammes',
    g: 'gram|grams|grammes', kg: 'kilogram|kilograms|kilogrammes|kilo|kilos', ounce: 'ounce|ounces', lb: 'pound|pounds',
    stone: 'stone', ml: 'millilitre|millilitres|milliliter|milliliters', l: 'litre|litres|liter|liters',
    mm: 'millimetre|millimetres|millimeters', cm: 'centimetre|centimetres|centimeters', m: 'metre|metres|meter|meters',
    km: 'kilometre|kilometres|kilometer|kilometers', inch: 'inch|inches', foot: 'foot|feet', yard: 'yard|yards', mile: 'mile|miles',
    celsius: 'degrees celsius|degrees centigrade|celsius|degrees|degree', fahrenheit: 'degrees fahrenheit|fahrenheit|degrees|degree',
    sterling: 'pound|pounds|pounds sterling', penny: 'pence|pennies', euro: 'euro|euros', cent: 'cent|cents', dollar: 'dollar|dollars',
    peso: 'peso|pesos', rupee: 'rupee|rupees', zloty: 'zloty|zlotys',
  },
  limits: {
    most:
      'no more than|not more than|up to|at most|a maximum of|maximum of|maximum|max|less than|fewer than|lower than|shorter than|younger than|under|below|within|no longer than|no later than|not later than|not exceeding|no greater than|a limit of|earlier than|no older than',
    least:
      'more than|at least|no less than|not less than|no fewer than|a minimum of|minimum of|minimum|over|above|greater than|longer than|older than|higher than|later than|in excess of|exceeding|exceeds|no earlier than|not earlier than|no sooner than',
    mostAfter: 'or less|or fewer|or under|or below|or younger|or earlier|or sooner|at most|at the most|maximum|at the latest|or before',
    leastAfter: 'or more|or over|or above|or older|or later|or longer|and over|and above|at least|at the earliest|minimum|onwards',
    until: 'by|before|until|till|up until|on or before',
    since: 'after|from|since|on or after|starting',
  },
  minus: 'minus|negative',
  belowZero: 'below zero|below freezing|sub-zero|below nought',
  halves: [
    { before: 'half past', adds: 1 / 2, clock: true },
    { before: 'quarter past|a quarter past', adds: 1 / 4, clock: true },
    { before: 'quarter to|a quarter to', adds: -1 / 4, clock: true },
    { before: 'twenty past', adds: 1 / 3, clock: true },
    { before: 'ten past', adds: 1 / 6, clock: true },
    { before: 'five past', adds: 1 / 12, clock: true },
    { after: 'and a half', adds: 1 / 2 },
    { after: 'and a quarter', adds: 1 / 4 },
    { after: 'and three quarters', adds: 3 / 4 },
  ],
  dayParts: { place: 'after', morning: 'in the morning', afternoon: 'in the afternoon|in the evening', night: 'at night' },
  negation: {
    strong:
      "not|cannot|no|never|none|nobody|nothing|nowhere|*n't|dont|doesnt|didnt|isnt|arent|wasnt|werent|cant|wont|wouldnt|couldnt|shouldnt|havent|hasnt|hadnt",
    without: 'without',
    concord: 'neither|nor',
    idioms:
      'no more than|no less than|no fewer than|no later than|no earlier than|no sooner than|not more than|not less than|not later than|not to mention|no doubt|whether or not|if this is not the case|if that is not the case|if not the case|nothing but|nothing more than|not for profit|no matter|no wonder|why not|not hesitate|don\'t hesitate|never hesitate|not uncommon|not unusual',
    limits: 'not only|not just|not simply|not merely|not least',
    closing: 'or not',
    alike: 'unable|unclear|hardly|barely|scarcely|ignorant|non|unless|failure to|fail to|fails to|failed to|failing to|disagree|disagrees|disagreed',
    opposites:
      'unsafe|unpaid|unwell|unsuitable|unfit|unnecessar*|yet to|still to|noness*|nonprof*|nonpay*|undoubtedly|unlawful|illegal*|invalid|impossible|void|exempt*|optional|voluntary|prohibited|forbidden|banned|barred|otherwise|keep out|keep off|keep away|out of order|out of service',
    soft:
      "unlikely|unaware|unknown|uncertain|un*ed|unwilling|unprecedented|unusual|uncommon|improper*|incapable|inability|insufficient*|inadequate*|incorrect*|incomplete*|inactive|invisible|ineffective*|irrelevant|irregular|irresponsible|ignor*|fail*|lack*|refus*|denial|disagree*|disappear*|discontinu*|dislike*|disallow*|avoid*|prevent*|prohibit|prohibits|prohibiting|prohibition*|forbid|forbids|forbade|stop*|ban|bans|absen*|free|waive*|withh*|closed|closes|sold out|missing|miss|missed|rare|seldom|only|too|less|little|fewer|except*|rather|instead|far from|neglect*|non*|*less|rule out|ruled out|rules out|still|loss|lost|lose|empty|vain|quit|beyond|short of|shortage*|shortfall*|depriv*|decline|declined|declines|declining|mistrust*|distrust*|intoleran*|asymptomatic|anonymous*|un*en|irreplaceable|impractical*|indirect*|obliquely|ill advised|disregard*|wrong|anything but|until|mere|merely|remains to be",
  },
  abbreviations:
    'dr|mr|mrs|ms|mx|prof|rev|hon|st|sgt|capt|lt|col|gen|maj|sen|rep|gov|messrs|e.g|eg|i.e|ie|cf|approx|dept|est|fig|figs|para|paras|pp|vol|sec|ed|eds|vs|v|ave|rd|blvd|tel|ext|ref|incl|excl|min|max|no|nos|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec',
};

export const englishModals: ModalWords = {
  duties: {
    must:
      'must|have to|has to|had to|having to|need to|needs to|needed to|have got to|has got to|required to|is required|are required|obliged to|shall|compulsory|mandatory|necessary to|necessary for|essential to|essential that',
    'must not':
      "must not|mustn't|must never|shall not|shan't|shall never|cannot|can not|can't|can never|not allowed|*n't allowed|not permitted|*n't permitted|not be allowed|not be permitted|not able to|*n't able to|not be able to|unable to|prohibited|forbidden|banned",
    should: 'should|ought to|ought|recommended|advised to|advisable|supposed to',
    'should not': "should not|shouldn't|should never|ought not|not recommended|*n't recommended|not advised to|not advisable",
    may: 'may|might|could|perhaps|possibly|maybe',
    'may not': "may not|mayn't|might not|mightn't|could not|couldn't|may never",
    can: 'can|able to|allowed to|permitted to|entitled to|allowed|permitted',
    will: "will|*'ll|going to|would|'d be",
    'will not': "will not|won't|will never|would not|wouldn't|not going to|*n't going to",
    'need not':
      "need not|needn't|not have to|*n't have to|not _ have to|*n't _ have to|never have to|not need to|*n't need to|not _ need to|*n't _ need to|no need to|not required|*n't required|not _ required|not obliged to|*n't obliged to|not compulsory|not mandatory|not necessary|*n't necessary|is voluntary|are voluntary|is _ voluntary|are _ voluntary|is optional|are optional|is _ optional|are _ optional",
  },
  instructions:
    'accept|add|agree|allow|answer|appeal|apply|arrange|arrive|ask|attach|attend|avoid|be|book|bring|buy|call|cancel|check|choose|claim|clean|clear|close|collect|come|complete|confirm|consider|contact|continue|cook|cover|cut|decide|deliver|dial|do|drink|drive|eat|email|enclose|ensure|enter|fill|find|finish|follow|get|give|go|hand|have|help|hold|include|inform|insert|join|keep|lay|leave|let|limit|listen|lock|look|make|measure|mix|move|notify|obtain|open|park|pay|phone|pick|place|pour|prepare|press|print|produce|provide|pull|push|put|read|record|recycle|refer|register|remain|remember|remove|renew|repay|repeat|replace|reply|report|request|rest|return|review|ring|rinse|save|say|scan|seal|see|seek|select|send|serve|set|shake|share|show|sign|sit|speak|stand|start|state|stay|stop|store|submit|supply|swallow|switch|take|talk|tell|test|throw|touch|try|turn|type|update|upload|use|vacate|visit|wait|walk|wash|watch|wear|work|write',
  conditions: {
    unless: 'unless',
    'only if': 'only if',
    if: 'if',
    'at least': 'at least|no less than|not less than|no fewer than|a minimum of',
    'at most': 'at most|no more than|not more than|a maximum of',
    'up to': 'up to',
    within: 'within',
    'no later than': 'no later than|not later than',
    before: 'before',
    after: 'after',
    until: 'until|till',
    'as long as': 'as long as|provided that|provided|on condition that',
    except: 'except|except for|excluding|apart from',
    only: 'only',
  },
};
