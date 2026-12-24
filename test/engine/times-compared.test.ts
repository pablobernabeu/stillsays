/** The same for times, dates, weekdays and limits. */

import { findsIn } from './help.ts';

findsIn('times from one hour to another', [
  ['none', 'Open 2-4pm.', 'es', 'Abierto de 14:00 a 16:00.'],
  ['none', 'Open 2-4pm.', 'fr', 'Ouvert de 14 h à 16 h.'],
  ['none', 'Open 3-5pm.', 'pl', 'Otwarte od 15.00 do 17.00.'],
  ['none', 'Open 6-8pm.', 'pt', 'Aberto das 18h às 20h.'],
  ['none', 'Open 6-8pm.', 'tr', '18.00 ile 20.00 arası açık.'],
  ['none', 'Open 2-4pm.', 'ro', 'Deschis între orele 14 și 16.'],
  ['none', 'Open 2-4pm.', 'de', 'Geöffnet von 14 bis 16 Uhr.'],
  ['none', 'Open from 11am to 2pm.', 'es', 'Abierto de 11:00 a 14:00.'],
  ['none', 'Open 11-2pm.', 'es', 'Abierto de 11:00 a 14:00.'],
  ['main', 'Open 2-4pm.', 'es', 'Abierto de 15:00 a 16:00.'],
]);

findsIn('times as they are said', [
  ['none', 'Come at half past two.', 'es', 'Venga a las 14:30.'],
  ['none', 'Come at half past two.', 'es', 'Venga a las dos y media.'],
  ['none', 'Come at 2.30pm.', 'it', 'Venga alle due e mezza.'],
  ['none', 'Come at 3.30pm.', 'hi', 'दोपहर साढ़े तीन बजे आएं।'],
  ['none', 'Come at 3.30pm.', 'ur', 'سہ پہر ساڑھے تین بجے آئیں۔'],
  ['none', 'Come at 3.45pm.', 'hi', 'दोपहर पौने चार बजे आएं।'],
  ['none', 'Come at 3.45pm.', 'ur', 'سہ پہر پونے چار بجے آئیں۔'],
  ['none', 'Come at 3.15pm.', 'hi', 'दोपहर सवा तीन बजे आएं।'],
  ['none', 'Come at quarter to nine.', 'es', 'Venga a las 8:45.'],
  ['none', 'Arrive at 14:30.', 'en', 'Arrive at half past two.'],
  ['none', 'Found at 7.55am.', 'bn', 'সকাল ৭ টা ৫৫ মিনিটে পাওয়া যায়।'],
  ['main', 'Come at half past two.', 'es', 'Venga a las 15:30.'],
]);

findsIn('morning and evening', [
  ['main', 'Come at 9am.', 'es', 'Venga a las 9 de la noche.'],
  ['none', 'Come at 9am.', 'es', 'Venga a las 9 de la mañana.'],
  ['none', 'Come at 9am.', 'hi', 'सुबह 9 बजे आएं।'],
  ['main', 'Come at 12.30pm.', 'es', 'Venga a las 00:30.'],
]);

findsIn('times of four figures', [
  ['none', 'Open 0900 to 1700.', 'en', 'Open 9am to 5pm.'],
  ['none', 'Charges apply between 0800 and 1830 hours.', 'en', 'You pay between 8am and 6.30pm.'],
  ['none', 'It lands at 1200 GMT.', 'es', 'Aterriza a las 12:00 GMT.'],
  ['none', 'The 2019-2020 season', 'es', 'La temporada 2019-2020'],
]);

findsIn('times with raised minutes', [
  ['none', 'Come at 2.30pm.', 'pl', 'Proszę przyjść o godz. 14³⁰.'],
  ['none', 'Come at 10.15am.', 'pl', 'Proszę przyjść o godzinie 10¹⁵.'],
  ['none', 'Come at 2.30pm.', 'de', 'Kommen Sie um 14³⁰ Uhr.'],
  ['none', 'Open from 8.30am to 4.30pm.', 'ro', 'Deschis: 8³⁰–16³⁰.'],
  ['none', 'Open from 8am to 4.30pm.', 'pl', 'Czynne od 8⁰⁰ do 16³⁰.'],
  ['none', 'Come between 10.15am and 10.45am.', 'pl', 'Proszę przyjść między godz. 10¹⁵ a 10⁴⁵.'],
  ['main', 'Come at 2pm.', 'pl', 'Proszę przyjść o godz. 14³⁰.'],
  ['main', 'Open from 8am to 4pm.', 'ro', 'Deschis între orele 8⁰⁰ și 16³⁰.'],
  ['none', 'It holds 10¹⁵ particles.', 'pl', 'Zawiera 10¹⁵ cząstek.'],
  ['none', 'It holds 10¹⁰ to 10¹⁵ particles.', 'pl', 'Zawiera od 10¹⁰ do 10¹⁵ cząstek.'],
  ['none', 'Tickets cost £4 to £6.', 'pl', 'Bilety kosztują od 4⁰⁰ do 6⁰⁰ £.'],
  ['none', 'Tickets cost £4 to £6.', 'pl', 'Bilety kosztują od 4⁰⁰ do 6⁰⁰ funtów.'],
  ['none', 'Tickets cost £15 to £20.', 'ru', 'Билеты стоят от 15⁰⁰ до 20⁰⁰ фунтов.'],
  ['none', 'Reply within 14 days.', 'es', 'Responda en 14¹² días.'],
]);

findsIn('day and month', [
  ['main', "It was their first win since August's triumph, and they are eight points behind.", 'es', 'Fue su primera victoria desde el triunfo de febrero, y están a ocho puntos.'],
  ['hint', 'In October, the group began a trial in 10 countries.', 'hi', 'मार्च में, समूह ने 10 देशों में ट्रायल शुरू किया।'],
  ['none', 'It starts in June.', 'zh', '6月开始。'],
  ['main', 'Pay by 06/04/2027.', 'es', 'Pague antes del 4 de junio de 2027.'],
  ['main', 'Pay by 06/04/2027.', 'fr', 'Payez avant le 4 juin 2027.'],
  ['main', 'Pay by 6 April 2027.', 'es', 'Pague antes del 04/06/2027.'],
  ['none', 'Pay by 6 April 2027.', 'es', 'Pague antes del 06/04/2027.'],
  ['main', 'You may apply from 1 July.', 'fr', 'Vous pouvez faire une demande à partir du 1er mai.'],
  ['main', 'You may apply from 1 July.', 'en', 'You may apply from 1 May.'],
  ['main', 'Please come on 11 March. You may bring a friend.', 'es', 'Venga el 11 de mayo. Puede traer a un amigo.'],
  ['main', 'Between 1 August and 31 December', 'en', 'Between 8 August and 31 December'],
  ['main', 'It opens on 8 August.', 'ar', 'يفتح في الثامن من تموز.'],
  ['none', 'It opens on 8 August.', 'ar', 'يفتح في الثامن من آب.'],
  ['main', 'It ends on 3 May.', 'de', 'Es endet am 3. März.'],
  ['none', 'Your visit is on 3 May 2027. Come early.', 'de', 'Der Termin ist am 3. Mai 2027. Kommen Sie früh.'],
  ['none', 'It is on the 2nd floor. Come in.', 'de', 'Es ist im 2. Stock. Kommen Sie herein.'],
  ['main', 'Paid on 2 March 2020.', 'gu', 'આ ચુકવણી 3 માર્ચ 2020 ના રોજ કરવામાં આવી હતી.'],
]);

findsIn('weekdays', [
  ['main', 'Come on Wednesday 14 April.', 'es', 'Venga el martes 14 de abril.'],
  ['none', 'Come on Wednesday 14 April.', 'es', 'Venga el 14 de abril.'],
  ['main', 'Come on Monday.', 'pl', 'Proszę przyjść we wtorek.'],
  ['none', 'On Friday morning he came.', 'pl', 'W piątek rano przyszedł.'],
  ['none', 'It takes months.', 'ro', 'Durează luni de zile.'],
  ['main', 'Come on Monday 3 May.', 'en', 'Come on Tuesday 3 May.'],
]);

findsIn('more than, at most and before', [
  ['main', 'Take no more than 4 tablets a day.', 'es', 'Tome más de 4 comprimidos al día.'],
  ['main', 'Take no more than 4 tablets a day.', 'en', 'Take more than 4 tablets a day.'],
  ['main', 'You must arrive no later than 9am.', 'en', 'You must arrive later than 9am.'],
  ['main', 'Give paracetamol no more than 4 times in 24 hours.', 'ar', 'أعطه الباراسيتامول أكثر من ٤ مرات خلال ٢٤ ساعة.'],
  ['none', 'Take no more than 4 tablets a day.', 'es', 'No tome más de 4 comprimidos al día.'],
  ['none', 'Do not take more than 8 puffs a day.', 'fr', 'Ne prenez pas plus de 8 bouffées par jour.'],
  ['none', 'Take no more than 4 tablets a day.', 'en', 'Take up to 4 tablets a day.'],
  ['none', 'Call at least 48 hours before.', 'es', 'Llame al menos 48 horas antes.'],
  ['main', 'Call at least 48 hours before.', 'es', 'Llame como máximo 48 horas antes.'],
  ['main', 'Pay before 1 September.', 'en', 'Pay after 1 September.'],
]);

findsIn('the signs for more and less', [
  ['main', 'Call us if the temperature is >38°C.', 'es', 'Llámenos si la temperatura es <38 °C.'],
  ['main', 'Call us if the temperature is above 38°C.', 'es', 'Llámenos si la temperatura es <38 °C.'],
  ['main', 'Children aged ≥ 5 years pay £3.', 'en', 'Children aged ≤ 5 years pay £3.'],
  ['main', 'Keep it at <=-18°C.', 'fr', 'Conservez-le à >=-18 °C.'],
  ['main', 'It is for people aged ≥65 years.', 'ar', 'هذا مخصص لمن أعمارهم أقل من 65 عامًا.'],
  ['hint', 'It is for people aged ≥65 years.', 'ur', 'یہ ≤65 سال کے لوگوں کے لیے ہے۔'],
  ['hint', 'The level must be >15 mmol/L.', 'ru', 'Уровень должен быть <15 ммоль/л.'],
  ['none', 'It is for people aged ≥65 years.', 'ur', 'یہ ≥65 سال کے لوگوں کے لیے ہے۔'],
  ['none', 'Children aged ≥5 years pay £3.', 'es', 'Los niños de 5 años o más pagan 3 £.'],
  ['none', 'Take ≤8 tablets a day.', 'es', 'No tome más de 8 comprimidos al día.'],
  ['none', 'Keep it at <25°C.', 'en', 'Do not store it above 25°C.'],
  ['none', 'Children <5 years and adults >65 years pay nothing.', 'es', 'Los adultos >65 años y los niños <5 años no pagan.'],
  ['none', 'Press Menu -> 3 to pay up to 3 bills.', 'es', 'Pulse Menú -> 3 para pagar hasta 3 facturas.'],
  ['none', 'Open 9am > 5pm', 'fr', "Ouvert de 9 h jusqu'à 17 h"],
]);
