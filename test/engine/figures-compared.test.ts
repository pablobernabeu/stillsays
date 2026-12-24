/** What a changed number, unit, telephone number or code leads to, and what has to stay quiet. */

import { findsIn } from './help.ts';

findsIn('fractions and shares', [
  ['main', 'Take ½ tablet twice a day.', 'es', 'Tome 2 comprimidos dos veces al día.'],
  ['main', 'Take ¼ tablet a day.', 'es', 'Tome 4 comprimidos al día.'],
  ['main', 'Add ¼ teaspoon of salt.', 'es', 'Añada 4 cucharaditas de sal.'],
  ['main', 'Take ½ tablet twice a day.', 'en', 'Take 2 tablets twice a day.'],
  ['none', 'Add 3/4 cup of milk.', 'es', 'Añada ¾ de taza de leche.'],
  ['none', 'Half of the patients got better.', 'es', 'El 50 % de los pacientes mejoró.'],
  ['none', '1 in 5 people agreed.', 'es', 'El 20 % de las personas estaba de acuerdo.'],
  ['none', '9 out of 10 people agreed.', 'fr', '90 % des gens étaient d’accord.'],
  ['main', '1 in 5 people agreed.', 'es', 'El 25 % de las personas estaba de acuerdo.'],
]);

findsIn('units, currencies, per cent and sign', [
  ['main', 'Give 5 mg.', 'es', 'Dé 5 g.'],
  ['main', 'Give 5 mg.', 'es', 'Dé 5 ml.'],
  ['main', 'Check every 5 minutes.', 'es', 'Compruebe cada 5 horas.'],
  ['main', 'Reply within 5 days.', 'es', 'Responda en 5 meses.'],
  ['main', 'Pay £50.', 'es', 'Pague 50 €.'],
  ['main', 'Pay £50.', 'es', 'Pague 50 dólares.'],
  ['main', 'Pay £50.', 'en', 'Pay $50.'],
  ['main', 'You get 5% back.', 'es', 'Recibe 5 £.'],
  ['main', 'Keep it at -18°C.', 'es', 'Guárdelo a 18 °C.'],
  ['main', 'Reply within 5 days.', 'en', 'Reply within 5 weeks.'],
  ['none', 'Keep it at -18°C.', 'es', 'Guárdelo a 18 grados bajo cero.'],
  ['none', 'Give 5 ml (one teaspoon).', 'fr', 'Donnez 5 ml (une cuillère à café).'],
  ['none', 'Pay within 10 working days.', 'es', 'Pague en 10 días hábiles.'],
  ['none', 'A fee of £30 a month.', 'pl', 'Opłata 30 funtów miesięcznie.'],
  ['none', 'It costs $350,000.', 'fr', 'Cela coûte 350 000 dollars.'],
  ['none', 'Give 250 micrograms.', 'en', 'Give 250 mcg.'],
  ['hint', 'He stood 30 yards away.', 'fr', 'Il se tenait à 30 mètres.'],
  ['hint', 'Give 1,125 mg.', 'es', 'Dé 1,125 mg.'],
]);

findsIn('telephone numbers', [
  ['main', 'Call us on 01632 960 147 before you travel.', 'es', 'Llámenos al 01632 960 14 antes de viajar.'],
  ['main', 'Call us on 01632 960 147 before you travel.', 'es', 'Llámenos al 01632 960 1 antes de viajar.'],
  ['main', 'Call us on 01632 960 147 before you travel.', 'es', 'Llámenos al 01632 960 1470 antes de viajar.'],
  ['main', 'Call 0300 330 3030.', 'es', 'Llame al 0300 300 3030.'],
  ['main', 'Call 0808 808 0808.', 'en', 'Call 0808 800 0808.'],
  ['main', 'Telephone: 0800 169 0310', 'en', 'Telephone: 0100 169 0310'],
  ['main', 'Telephone: 0800 169 0310', 'en', 'Telephone: 0800 169 7310'],
  ['main', 'Telephone: 0800 731 0297', 'en', 'Telephone: 8000 731 0297'],
  ['none', 'Call +44 20 7946 0958.', 'es', 'Llame al 020 7946 0958.'],
  ['none', 'Call +44 (0)20 7946 0958.', 'pl', 'Zadzwoń: 0044 20 7946 0958.'],
  ['none', 'Call 020 7946 0958.', 'ar', 'اتصل على 0958 7946 020.'],
  ['none', 'Call 020 7946 0958.', 'und', 'חייגו 0958 7946 020.'],
  ['none', 'Call 01632 960 147 or 01632 960 258.', 'ar', 'اتصل على 147 960 01632 أو 258 960 01632.'],
  ['none', 'Call 01632 960 147 or 01632 960 258.', 'es', 'Llame al 01632 960 258 o al 01632 960 147.'],
  ['none', 'Call 0300 123 4567.', 'fr', 'Appelez le 0300 1234567.'],
  ['main', 'Call 020 7946 0958.', 'ar', 'اتصل على 020 0958 7946.'],
  ['main', 'Call 020 7946 0958.', 'es', 'Llame al 0958 7946 020.'],
  ['main', 'Call 0161 496 0777.', 'en', 'Call 0161 0777 496.'],
  ['main', 'Call 0161 496 0777.', 'en', 'Call 0777 496 0161.'],
  ['main', 'Call +44 20 7946 0958.', 'pl', 'Zadzwoń: +44 20 0958 7946.'],
  ['main', 'Call 01632 960 147 or 01632 960 258.', 'es', 'Llame al 01632 960 147 o al 01632 258 960.'],
]);

findsIn('codes and postcodes', [
  ['main', 'Send it to RG1 5AN.', 'es', 'Envíelo a RG1 5NA.'],
  ['main', 'Send it to OX4 9ZZ.', 'ar', 'أرسله إلى OX4 9ZX.'],
  ['main', 'We are at 12A Mill Lane.', 'es', 'Estamos en 12B Mill Lane.'],
  ['main', 'Quote HB/7731/K.', 'pl', 'Podaj HC/7731/K.'],
  ['main', 'Fill in form SA100.', 'en', 'Fill in form SB100.'],
  ['main', 'Take bus 4A.', 'es', 'Tome el autobús 4B.'],
  ['main', 'Your number is AB123456.', 'es', 'Su número es BA123456.'],
  ['main', 'Your file is 00123.', 'es', 'Su expediente es 0123.'],
  ['main', 'Come to NG1 4AB on 14 August.', 'es', 'Venga a NG1 4AB el 4 de agosto.'],
  ['none', 'Send it to RG1 5AN.', 'es', 'Envíelo a RG1 5AN.'],
  ['none', 'The 12-week course starts.', 'en', 'The 12 week course starts.'],
  ['none', 'Sales rose in Q1.', 'es', 'Las ventas subieron en el T1.'],
  ['no main', 'The EU27 agreed.', 'fr', "L'UE27 a accepté."],
  ['none', 'Wash hands to stop COVID-19.', 'bn', 'COVID-19-এর বিস্তার রোধে হাত ধোবেন।'],
]);

findsIn('two values that have changed places', [
  ['main', 'Adult ticket £8. Child ticket £5.', 'es', 'Entrada de adulto: 5 £. Entrada infantil: 8 £.'],
  ['main', 'The course starts on 4 March. It ends on 9 June.', 'es', 'El curso empieza el 9 de junio. Termina el 4 de marzo.'],
  ['main', 'Take 2 white tablets and 4 red tablets.', 'en', 'Take 4 white tablets and 2 red tablets.'],
  ['none', 'Take 2 white tablets and 4 red tablets.', 'en', 'Take 4 red tablets and 2 white tablets.'],
]);

findsIn('a figure replaced by another of the same sentence', [
  ['hint', 'Take 2 tablets 4 times a day for 2 weeks.', 'es', 'Tome 4 comprimidos 4 veces al día durante 2 semanas.'],
  ['hint', 'Take 2 tablets 4 times a day for 2 weeks.', 'en', 'Take 4 tablets 4 times a day for 2 weeks.'],
  ['hint', 'Take 1 tablet 2 times a day for 1 week.', 'ru', 'Принимайте 2 таблетки 2 раза в день в течение 1 недели.'],
  ['hint', 'It costs £10 for adults, £5 for children and £5 for carers.', 'es', 'Cuesta 10 £ para adultos, 10 £ para niños y 5 £ para cuidadores.'],
  ['hint', 'We meet on 3 March, 10 March and 3 April.', 'fr', 'Nous nous réunissons le 3 mars, le 10 mars et le 10 avril.'],
  ['hint', 'Open from 9am to 1pm on Monday and from 9am to 5pm on Friday.', 'es', 'Abierto de 9:00 a 13:00 el lunes y de 13:00 a 17:00 el viernes.'],
  ['none', 'Take 2 tablets 4 times a day for 2 weeks.', 'ru', 'Принимайте по 2 таблетки 4 раза в день в течение 2 недель, все 4 раза после еды.'],
  ['none', 'Take 2 tablets 4 times a day for 2 weeks.', 'es', 'Tome dos comprimidos 4 veces al día durante 2 semanas, 4 veces cada día.'],
  ['none', 'At 2pm, 2 nurses and 4 doctors will meet you, and at 4pm you can go.', 'ro', 'La orele 14, 2 asistente și 4 medici vă vor întâmpina, iar la orele 16 puteți pleca.'],
  ['none', 'It is 10 miles (16 km) to Ayr and 10 miles to Troon.', 'es', 'Hay 16 km (10 millas) hasta Ayr y 16 km hasta Troon.'],
  ['none', 'Reply within 28 days (4 weeks), and pay within 28 days.', 'es', 'Responda en 4 semanas (28 días) y pague en 4 semanas.'],
  [
    'none', 'Take 2 tablets and 4 capsules within 2 hours of a meal. Do this for 4 days in total, please.', 'es',
    'Durante 4 días, tome 2 comprimidos y 4 cápsulas. Hágalo en las 2 horas siguientes a una comida, por favor.',
  ],
]);

findsIn('one, two and a half', [
  ['main', 'Take one tablet a day.', 'en', 'Take two tablets a day.'],
  ['hint', 'Take one tablet a day.', 'es', 'Tome dos comprimidos al día.'],
  ['hint', 'Give your child one dose.', 'es', 'Dé a su hijo dos dosis.'],
  ['hint', 'Two weeks before the test', 'es', 'Una semana antes de la prueba'],
  ['hint', 'Take half a tablet at night.', 'es', 'Tome dos comprimidos por la noche.'],
  ['none', 'One of the two doctors will see you.', 'es', 'Uno de los dos médicos le atenderá.'],
  ['none', 'Both forms are needed.', 'es', 'Se necesitan los dos formularios.'],
  ['main', 'Take half a tablet at night.', 'en', 'Take one tablet at night.'],
  ['main', 'Take 1 tablet at night.', 'en', 'Take half a tablet at night.'],
  ['main', 'The visit takes half an hour.', 'en', 'The visit takes one hour.'],
  ['main', 'Come back in half an hour.', 'en', 'Come back in two hours.'],
  ['main', 'Take half a tablet at night.', 'en', 'Take one or two tablets at night.'],
  ['main', 'Take half a tablet a day.', 'en', 'Take one tablet every two days.'],
  ['main', 'TAKE HALF A TABLET AT NIGHT.', 'en', 'TAKE TWO TABLETS AT NIGHT.'],
  ['main', 'Take half a tablet at night. Keep the other half.', 'en', 'Take two tablets at night. Keep the other half.'],
  ['hint', 'Take half a tablet at night.', 'es', 'Tome un comprimido por la noche.'],
  ['hint', 'Take half a tablet at night.', 'pl', 'Weź jedną tabletkę na noc.'],
  ['hint', 'Take one tablet at night.', 'es', 'Tome medio comprimido por la noche.'],
  ['hint', 'Take one tablet.', 'fr', 'Prenez un demi-comprimé.'],
  ['hint', 'Take one tablet.', 'ro', 'Luați o jumătate de tabletă.'],
  ['hint', 'Take one tablet.', 'tr', 'Yarım tablet alın.'],
  ['hint', 'Take two tablets.', 'es', 'Tome medio comprimido.'],
  ['hint', 'Take half a tablet at night. Keep the other half.', 'es', 'Tome un comprimido por la noche. Guarde la otra mitad.'],
]);

findsIn('halves that agree', [
  ['none', 'Cut the tablet in half and take one piece.', 'en', 'Split the tablet and take one piece.'],
  ['none', 'Cut the tablet in half and take one piece.', 'es', 'Parta el comprimido y tome un trozo.'],
  ['none', 'Cut the tablet in half.', 'en', 'Cut the tablet in two.'],
  ['none', 'Cut the tablet in two.', 'es', 'Parta el comprimido por la mitad.'],
  ['none', 'Half of our staff work at home.', 'en', 'One in two of our staff work at home.'],
  ['none', 'Half of patients got better.', 'en', 'One patient in two got better.'],
  ['none', 'One of every two people has a car.', 'es', 'La mitad de la gente tiene coche.'],
  ['none', 'Take half a tablet.', 'en', 'Take one half of a tablet.'],
  ['none', 'Take half a tablet.', 'es', 'Tome la mitad de un comprimido.'],
  ['none', 'Take half a tablet.', 'fr', "Prenez la moitié d'un comprimé."],
  ['none', 'Take half a tablet.', 'pl', 'Weź połowę jednej tabletki.'],
  ['none', 'Take half a tablet once a day.', 'uk', 'Приймайте півтаблетки один раз на день.'],
  ['none', 'Take half a tablet.', 'ar', 'تناول نصف قرص واحد.'],
  ['none', 'Take half a tablet.', 'de', 'Nehmen Sie die Hälfte einer Tablette.'],
  ['none', 'A visit takes half an hour.', 'es', 'Una visita dura 30 minutos.'],
  ['none', 'It takes one and a half hours.', 'es', 'Dura una hora y media.'],
  ['none', 'Our shop is closed for half-term.', 'es', 'Cerramos una semana en vacaciones escolares.'],
  ['none', 'Do you need one by the middle of June?', 'pl', 'Czy potrzebujesz go do połowy czerwca?'],
  // The same words also mean a means and an average.
  ['none', 'Bring one means of payment.', 'es', 'Traiga un medio de pago.'],
  ['none', 'The average wait is one hour.', 'es', 'La espera media es de 1 hora.'],
]);

findsIn('numbers in words', [
  ['none', 'Pay £85.', 'fr', 'Payez quatre-vingt-cinq livres.'],
  ['none', 'Pay £70.', 'fr', 'Payez soixante-dix livres.'],
  ['none', 'Pay £72.', 'fr', 'Payez soixante-douze livres.'],
  ['none', 'Pay eighty pounds.', 'fr', 'Payez quatre-vingts livres.'],
  ['none', 'Come on 17 June.', 'fr', 'Venez le dix-sept juin.'],
  ['none', 'There are eighteen rooms.', 'fr', 'Il y a dix-huit chambres.'],
  ['main', 'There are eighteen rooms.', 'fr', 'Il y a dix-neuf chambres.'],
  ['none', 'Two million to three million people came.', 'es', 'Vinieron de dos a tres millones de personas.'],
  ['none', 'A dozen eggs.', 'es', '12 huevos.'],
  ['none', 'It took two decades.', 'es', 'Tardó 20 años.'],
]);

findsIn('short words that are no scale', [
  ['none', 'Visit us at 24 Mill Lane, Cardiff.', 'es', 'Visítenos en 24 Mill Lane, Cardiff.'],
  ['none', 'Room 12 MI', 'pt', 'Sala 12 MI'],
  ['none', 'Use 35 mm film.', 'pt', 'Use filme de 35 mm.'],
  ['none', 'It is 80 km (50 mi) away.', 'pt', 'Fica a 80 km (50 mi).'],
  ['none', 'It covers 5 km2.', 'es', 'Ocupa 5 km².'],
  ['none', 'A crowd of 25,000 people.', 'pl', '25-tysięczny tłum.'],
]);

findsIn('the same amount in another unit', [
  ['hint', 'Pay within 28 days.', 'en', 'Pay within 4 weeks.'],
  ['hint', 'It takes 48 hours.', 'en', 'It takes 2 days.'],
  ['hint', 'It lasts 90 minutes.', 'en', 'It lasts 1.5 hours.'],
  ['hint', 'Sessions last 1 hour 30 minutes.', 'en', 'Sessions last 90 minutes.'],
  ['hint', 'Reply within 14 days.', 'es', 'Responda en un plazo de dos semanas.'],
  ['hint', 'It takes 18 months.', 'es', 'Tarda 1 año y medio.'],
  ['hint', 'Reply within one month.', 'en', 'Reply within 30 days.'],
  ['main', 'You get childcare for 38 weeks a year.', 'en', 'You get childcare for 48 weeks a year.'],
  ['main', 'Pay within 28 days.', 'en', 'Pay within 3 weeks.'],
  ['hint', 'Bake at 350°F.', 'es', 'Hornee a 180 °C.'],
  ['main', 'Courses up to level 3', 'en', 'Courses up to level 2'],
]);

findsIn('numbers of clauses and steps', [
  ['none', '1.1 The tenant pays the rent.', 'en', 'The tenant pays the rent.'],
  ['none', '3. Sign the form.', 'es', 'Firme el formulario.'],
  ['none', 'Step 3: Sign the form.', 'en', 'Sign the form.'],
  ['main', 'Ayr 38 - 17 Melrose', 'es', 'Ayr 83 - 17 Melrose'],
]);
