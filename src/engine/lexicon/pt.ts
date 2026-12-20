import type { Lexicon } from './types.ts';

export const pt: Lexicon = {
  lang: 'pt',
  decimal: ',',
  numbers: {
    2: 'dois|duas', 3: 'três', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', 8: 'oito', 9: 'nove',
    10: 'dez', 11: 'onze', 12: 'doze', 13: 'treze', 14: 'catorze|quatorze', 15: 'quinze',
    16: 'dezasseis|dezesseis', 17: 'dezassete|dezessete', 18: 'dezoito', 19: 'dezanove|dezenove',
    20: 'vinte', 30: 'trinta', 40: 'quarenta', 50: 'cinquenta', 60: 'sessenta', 70: 'setenta',
    80: 'oitenta', 90: 'noventa', 200: 'duzentos|duzentas', 300: 'trezentos|trezentas',
    400: 'quatrocentos|quatrocentas', 500: 'quinhentos|quinhentas', 600: 'seiscentos|seiscentas',
    700: 'setecentos|setecentas', 800: 'oitocentos|oitocentas', 900: 'novecentos|novecentas',
  },
  looseNumbers: {
    0: 'zero|meia-noite',
    1: 'um|uma|primeiro|primeira|primeiros|primeiras',
    2: 'quinzena|segundo|segunda|segundos|segundas|ambos|ambas|dobro|duplo|dupla|duplic*|dobr*|par|bi*',
    3: 'três quartos|terceiro|terceira|terceiros|terço|terços|triplo|tripla|triplic*|trio',
    4: 'quarto|quarta|quartos|quartas', 5: 'quinto|quinta|quintos', 6: 'meia dúzia|semestr*|sexto|sexta',
    7: 'sétimo|sétima', 8: 'oitavo|oitava|oitavos', 9: 'nono|nona',
    10: 'décimo|décima|década|dezena|dezenas', 11: 'décimo primeiro', 12: 'dúzia|dúzias|meio-dia',
    14: 'quinzena', 15: 'quinzena|um quarto|quarto de hora', 25: 'quarto|um quarto', 30: 'meia|meia hora',
    50: 'metade|meio|meia|meios', 75: 'três quartos',
  },
  groups: { 10: 'década|décadas|dezenas', 12: 'dúzia|dúzias', 100: 'século|séculos' },
  numberJoiner: 'e',
  scales: {
    100: 'cem|cento|centos|centena|centenas',
    1e3: 'mil|milhar|milhares',
    1e6: 'milhão|milhões',
    1e9: 'mil milhões|bilhão|bilhões',
    1e12: 'bilião|biliões|trilhão|trilhões',
  },
  // 'mm' is also an abbreviation of a thousand million, but far more often stands for millimetres.
  scaleSymbols: { 1e6: 'mi|mio', 1e9: 'bi' },
  months: [
    'janeiro|jan', 'fevereiro|fev', 'março|mar', 'abril|abr', 'maio|mai', 'junho|jun', 'julho|jul',
    'agosto|ago', 'setembro|set', 'outubro|out', 'novembro|nov', 'dezembro|dez',
  ],
  dateJoiner: 'de|do',
  percent: 'por cento|porcento',
  currencies: 'euros|euro|libras|libra|dólares|dólar|reais|rupias',
  weekdays: [
    'segunda-feira|segundas-feiras', 'terça-feira|terças-feiras', 'quarta-feira|quartas-feiras', 'quinta-feira|quintas-feiras',
    'sexta-feira|sextas-feiras', 'sábado|sábados', 'domingo|domingos',
  ],
  looseWeekdays: ['segunda|segundas|seg', 'terça|terças', 'quarta|quartas|qua', 'quinta|quintas|qui', 'sexta|sextas|sex', 'sáb', 'dom'],
  units: {
    second: 'segundo|segundos', minute: 'minuto|minutos|min', hour: 'hora|horas', day: 'dia|dias',
    'working-day': 'dia útil|dias úteis', week: 'semana|semanas', month: 'mês|meses', year: 'ano|anos',
    mcg: 'micrograma|microgramas', mg: 'miligrama|miligramas', g: 'grama|gramas', kg: 'quilo|quilos|quilograma|quilogramas', ounce: 'onça|onças',
    lb: 'libra|libras', ml: 'mililitro|mililitros', l: 'litro|litros', mm: 'milímetro|milímetros', cm: 'centímetro|centímetros',
    m: 'metro|metros', km: 'quilómetro|quilómetros|quilômetro|quilômetros', inch: 'polegada|polegadas', foot: 'pé|pés', mile: 'milha|milhas',
    celsius: 'graus celsius|graus centígrados|graus|grau', fahrenheit: 'graus fahrenheit|graus|grau',
    sterling: 'libra|libras|libras esterlinas', penny: 'pence', euro: 'euro|euros', cent: 'centavo|centavos|cêntimo|cêntimos',
    dollar: 'dólar|dólares', peso: 'peso|pesos', rupee: 'rupia|rupias', real: 'real|reais',
  },
  limits: {
    most:
      'não mais de|não mais do que|até|no máximo|um máximo de|máximo de|máximo|menos de|menos do que|menor de|menores de|inferior a|inferiores a|abaixo de|abaixo dos',
    least:
      'mais de|mais do que|pelo menos|no mínimo|um mínimo de|mínimo de|mínimo|não menos de|maior de|maiores de|superior a|superiores a|acima de|acima dos',
    mostAfter: 'ou menos|no máximo|máximo|o mais tardar|ou antes',
    leastAfter: 'ou mais|no mínimo|pelo menos|ou depois|em diante',
    until: 'antes de|antes do|antes das|até|até ao|até às|o mais tardar',
    since: 'depois de|depois do|depois das|após|a partir de|a partir do|a partir das|desde|mais tarde do que',
  },
  minus: 'menos',
  belowZero: 'abaixo de zero|negativo|negativos',
  halves: [
    { after: 'e meia|e meio', adds: 1 / 2 },
    { after: 'e um quarto', adds: 1 / 4 },
    { after: 'menos um quarto', adds: -1 / 4, clock: true },
    { before: 'um quarto para as|quinze para as', adds: -1 / 4, clock: true },
  ],
  dayParts: { place: 'after', morning: 'da manhã|da madrugada', afternoon: 'da tarde', night: 'da noite' },
  negation: {
    strong: 'não',
    without: 'sem',
    concord: 'nunca|jamais|ninguém|nada|nenhum|nenhuma|nenhuns|nenhumas|nem|tampouco',
    idioms:
      'não hesit*|sem hesitar|não só|não apenas|não somente|não obstante|não mais de|não menos de|sem dúvida|sem dúvidas|nada mais|nada menos|a não ser|não importa|sem precedentes|sem igual|por que não|até que não',
    closing: 'ou não',
    alike: 'a menos que|a não ser que|salvo se|incapaz|incapazes',
    opposites: 'caso contrário|de contrário|proibid*|isent*|facultativ*|opcional|opcionais|voluntári*|impossí*|impossib*|desnecessári*|inválid*|ilegal|ilegais',
    soft:
      'grátis|gratuit*|fechad*|fecha|fecham|esgotad*|incapa*|insuficien*|inadequad*|incorret*|incomplet*|inesperad*|inexisten*|insegur*|instáv*|inútil|inúteis|invisív*|ineficaz|inativ*|irregular*|irrelevante*|improváv*|desconhec*|desaparec*|desemprego|descart*|desacordo|fal*|fracass*|neg*|rejeit*|recus*|evit*|imped*|impeç*|proíb*|proibir*|proibição|carec*|carência*|ausên*|ausent*|somente|unicamente|salvo|exceto|deix*|pouco|poucos|pouca|poucas|raramente|raro|rara|raros|demais|demasiado|em vez|ao invés|mas sim|livre|livres|ignor*|perd*|longe de|dificilmente|difícil|parar|parou|independentemente|deixou de|deixar de|deixa de|deixam de',
  },
  abbreviations:
    'sr|sra|srs|srta|dr|dra|drs|prof|profa|profª|exmo|exma|p. ex|p.ex|ex|núm|n|nº|n.º|pág|págs|art|arts|cap|tel|av|aprox|depto|eng|sto|sta|cf|máx|mín|cia|ltda|ref|vol|r',
};
