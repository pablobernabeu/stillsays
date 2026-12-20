import type { Lexicon } from './types.ts';

const TEN_STEMS = ['dwudziesto', 'trzydziesto', 'czterdziesto', 'pięćdziesięcio', 'sześćdziesięcio', 'siedemdziesięcio', 'osiemdziesięcio', 'dziewięćdziesięcio'];
const UNIT_STEMS = ['jedno', 'dwu', 'trzy', 'cztero', 'pięcio', 'sześcio', 'siedmio', 'ośmio', 'dziewięcio'];

/** Ages are one word in Polish: 'czterdziestodwuletni' is 42 years old. */
function compounds(): Record<number, string> {
  const words: Record<number, string> = {};
  TEN_STEMS.forEach((ten, i) => UNIT_STEMS.forEach((unit, j) => (words[(i + 2) * 10 + j + 1] = `${ten}${unit}*`)));
  return words;
}

export const pl: Lexicon = {
  lang: 'pl',
  decimal: ',',
  numbers: {
    2: 'dwa|dwie|dwóch|dwu|dwaj|dwom|dwóm|dwoma|dwiema|dwoje', 3: 'trzy|trzech|trzem|trzema|troje|trzej',
    4: 'cztery|czterech|czterem|czterema|czworo|czterej', 5: 'pięć|pięciu|pięcioma|pięcioro',
    6: 'sześć|sześciu|sześcioma|sześcioro', 7: 'siedem|siedmiu|siedmioma|siedmioro',
    8: 'osiem|ośmiu|ośmioma|ośmioro', 9: 'dziewięć|dziewięciu|dziewięcioma|dziewięcioro',
    10: 'dziesięć|dziesięciu|dziesięcioma|dziesięcioro', 11: 'jedenaście|jedenastu', 12: 'dwanaście|dwunastu',
    13: 'trzynaście|trzynastu', 14: 'czternaście|czternastu', 15: 'piętnaście|piętnastu',
    16: 'szesnaście|szesnastu', 17: 'siedemnaście|siedemnastu', 18: 'osiemnaście|osiemnastu',
    19: 'dziewiętnaście|dziewiętnastu', 20: 'dwadzieścia|dwudziestu', 30: 'trzydzieści|trzydziestu',
    40: 'czterdzieści|czterdziestu', 50: 'pięćdziesiąt|pięćdziesięciu', 60: 'sześćdziesiąt|sześćdziesięciu',
    70: 'siedemdziesiąt|siedemdziesięciu', 80: 'osiemdziesiąt|osiemdziesięciu',
    90: 'dziewięćdziesiąt|dziewięćdziesięciu', 200: 'dwieście|dwustu', 300: 'trzysta|trzystu',
    400: 'czterysta|czterystu', 500: 'pięćset|pięciuset', 600: 'sześćset|sześciuset',
    700: 'siedemset|siedmiuset', 800: 'osiemset|ośmiuset', 900: 'dziewięćset|dziewięciuset',
  },
  looseNumbers: {
    ...compounds(),
    0: 'zero|zera|północ|północy',
    1: 'jeden|jedna|jedno|jedne*|jedną|pierwsz*|raz',
    2: 'drug*|dwukrotn*|dwu*|dwó*|podwójn*|podwoi*|oba|obie|obu|oboje|obojga|para|parę',
    3: 'trzy czwarte|trzech czwartych|trzeci*|trzykrotn*|trój*|potroi*|trzy*|tercj*', 4: 'czwart*|ćwier*|cztero*|kwarta*|czwór*',
    5: 'piąt*|pięcio*', 6: 'pół tuzina|półrocz*|półroczn*|szóst*|sześcio*', 7: 'siódm*|siedmio*', 8: 'ósm*|ośmio*', 9: 'dziewiąt*',
    10: 'dziesiąt*|dziesięcio*|dekad*', 11: 'jedenast*', 12: 'dwunast*|tuzin*|południe|południu|południa',
    13: 'trzynast*', 14: 'czternast*|dwutygodni*', 15: 'piętnast*|kwadrans*',
    16: 'szesnast*', 17: 'siedemnast*', 18: 'osiemnast*', 19: 'dziewiętnast*', 20: 'dwudziest*',
    25: 'ćwier*', 30: 'trzydziest*|wpół|pół|pół godziny', 40: 'czterdziest*',
    1.5: 'półtora|półtorej', 50: 'pięćdziesiąt*|pięćdziesięcio*|połow*|połów*|pół', 60: 'sześćdziesiąt*|sześćdziesięcio*', 70: 'siedemdziesiąt*|siedemdziesięcio*',
    75: 'trzy czwarte|trzech czwartych|siedemdziesięciopięcio*', 80: 'osiemdziesiąt*|osiemdziesięcio*', 90: 'dziewięćdziesiąt*|dziewięćdziesięcio*',
  },
  groups: { 10: 'dekada|dekady|dekad', 12: 'tuzin|tuziny|tuzinów', 100: 'wiek|wieki|wieków' },
  scales: {
    100: 'sto|stu|setk*|setek|setn*',
    1e3: 'tysi*|tysięcy',
    1e6: 'milion*',
    1e9: 'miliard*',
    1e12: 'bilion*',
  },
  scaleSymbols: { 1e3: 'tys', 1e6: 'mln', 1e9: 'mld', 1e12: 'bln' },
  months: [
    'styczeń|stycznia|styczniu|styczniem|styczniow*', 'luty|lutego|lutym|lutemu|lutow*', 'marzec|marca|marcu|marcem|marcow*',
    'kwiecień|kwietnia|kwietniu|kwietniem|kwietniow*', 'maj|maja|maju|majem|majow*', 'czerwiec|czerwca|czerwcu|czerwcem|czerwcow*',
    'lipiec|lipca|lipcu|lipcem|lipcow*', 'sierpień|sierpnia|sierpniu|sierpniem|sierpniow*', 'wrzesień|września|wrześniu|wrześniem|wrześniow*',
    'październik|października|październiku|październikiem|październikow*', 'listopad|listopada|listopadzie|listopadem|listopadow*',
    'grudzień|grudnia|grudniu|grudniem|grudniow*',
  ],
  ambiguousMonths: [5],
  percent: 'procent|procentu|procentach|proc',
  currencies: 'zł|złotych|złote|złoty|euro|funtów|funty|funta|funt|dolarów|dolary|dolara|rupii|gr',
  weekdays: [
    'poniedziałek|poniedziałku|poniedziałki|poniedziałkiem|poniedziałkow*', 'wtorek|wtorku|wtorki|wtorkiem|wtorkow*',
    'środa|środę|środy|środą|środow*', 'czwartek|czwartku|czwartki|czwartkiem|czwartkow*', 'piątek|piątku|piątkiem|piątkow*',
    'sobota|sobotę|soboty|sobotą|sobocie|sobotni*', 'niedziela|niedzielę|niedziele|niedzieli|niedzielą|niedzieln*',
  ],
  looseWeekdays: ['pon|pn', 'wt', 'śr', 'czw', 'pt', 'sob', 'niedz|nd'],
  units: {
    second: 'sekunda|sekundy|sekund', minute: 'minuta|minuty|minut|minutę|min', hour: 'godzina|godziny|godzin|godzinę|godz',
    day: 'dzień|dni|dnia|doba|doby|dób|dobę', 'working-day': 'dzień roboczy|dni robocze|dni roboczych', week: 'tydzień|tygodnie|tygodni|tygodnia',
    month: 'miesiąc|miesiące|miesięcy|miesiąca', year: 'rok|lata|lat|roku',
    mg: 'miligram*', g: 'gram|gramy|gramów', kg: 'kilogram*|kilo', ml: 'mililitr*', l: 'litr|litry|litrów|litra', cm: 'centymetr*', mm: 'milimetr*',
    m: 'metr|metry|metrów|metra', km: 'kilometr*', foot: 'stopa|stopy|stóp', mile: 'mila|mile|mil', ounce: 'uncja|uncje|uncji',
    celsius: 'stopień|stopnie|stopni|stopni celsjusza', fahrenheit: 'stopień|stopnie|stopni|stopni fahrenheita',
    sterling: 'funt|funty|funtów|funta', lb: 'funt|funty|funtów|funta', penny: 'pens|pensy|pensów', euro: 'euro', cent: 'cent|centy|centów',
    dollar: 'dolar|dolary|dolarów|dolara', zloty: 'zł|złoty|złote|złotych', rupee: 'rupia|rupie|rupii',
  },
  limits: {
    most: 'nie więcej niż|do|maksymalnie|maksimum|najwyżej|co najwyżej|mniej niż|poniżej|nie dłużej niż|nie później niż',
    least: 'więcej niż|ponad|powyżej|co najmniej|przynajmniej|minimum|minimalnie|nie mniej niż|dłużej niż|później niż|nie wcześniej niż',
    mostAfter: 'lub mniej|maksymalnie|najpóźniej',
    leastAfter: 'lub więcej|minimum|i więcej',
    until: 'do|do dnia|przed|najpóźniej',
    since: 'po|od|od dnia|począwszy od',
  },
  minus: 'minus',
  belowZero: 'poniżej zera',
  halves: [
    { before: 'wpół do', adds: -1 / 2, clock: true },
    { before: 'kwadrans po', adds: 1 / 4, clock: true },
    { before: 'za kwadrans', adds: -1 / 4, clock: true },
    { after: 'i pół', adds: 1 / 2 },
  ],
  dayParts: { place: 'after', morning: 'rano|przed południem', afternoon: 'po południu|wieczorem', night: 'w nocy' },
  negation: {
    strong: 'nie|brak|braku|brakuje|brakowało|brakiem',
    without: 'bez|beze',
    concord:
      'nigdy|nikt|nikogo|nikomu|nikim|nic|niczego|niczemu|niczym|żaden|żadna|żadne|żadnego|żadnej|żadnych|żadnym|żadną|żadnemu|ani|nigdzie',
    idioms:
      'nie waha*|nie krępuj*|bez wahania|nie tylko|nie więcej niż|nie mniej niż|nie później niż|nie wcześniej niż|bez wątpienia|bez przerwy|nie mówiąc|nie ma wątpliwości|bez względu na|nic dziwnego|dopóki nie|póki nie|zanim nie|dlaczego nie|bez precedensu|nie lada|za nie|na nie|o nie|przez nie',
    closing: 'czy nie|lub nie',
    alike: 'chyba że',
    opposites:
      'w przeciwnym razie|w przeciwnym wypadku|zakaz*|zabronion*|zabrania|zabrania się|wzbronion*|niedozwolon*|zwolnion*|dobrowoln*|nieobowiązkow*|niebezpieczn*|nieważn*|nieczynn*|niemożliw*|niepotrzebn*|nielegaln*',
    soft:
      'niewystarczając*|nieznan*|nieprawidłow*|niekompletn*|niezwykł*|nieoczekiwan*|niepewn*|nieskuteczn*|nieobecn*|nieregularn*|niezdoln*|nieudan*|nieufn*|niewiel*|niewłaściw*|nieco|niedostat*|niedob*|niechę*|niepowodz*|nierów*|nieświadom*|bezpłat*|darmow*|za darmo|zamknięt*|bezrob*|bezsen*|odmaw*|odmów*|odrzuc*|zaprzecz*|unik*|zapobie*|uniemożliw*|jedynie|wyłącznie|oprócz|poza|rzadk*|mało|zamiast|zbyt|za mało|mniej|ledwo|ledwie|przesta*|wolny od|wolna od|wolne od|wolnych od|utrac*|strac*|strat*|daleko|trudno|jeszcze|pozbaw*|zlekceważ*|zignor*|ignor*|niezależnie od|narusz*|wygas*',
  },
  abbreviations:
    'ul|al|pl|os|dr|prof|mgr|inż|np|tzn|tj|m.in|tzw|ok|godz|nr|str|św|im|ks|ww|wg|zob|por|tel|art|ust|pkt|poz|lek|med|hab|gen|płk|mjr|kpt|rozdz|par|maks|min|jw|w|p',
};
