/** The same for negation and for what one must, should or may do. */

import { findsIn } from './help.ts';

findsIn('polite phrases with a not', [
  ['none', 'Please contact us if you have questions.', 'es', 'No dude en ponerse en contacto con nosotros si tiene preguntas.'],
  ['none', 'Please contact us if you have questions.', 'fr', "N'hésitez pas à nous contacter si vous avez des questions."],
  ['none', 'Please contact us if you have questions.', 'it', 'Non esiti a contattarci se ha domande.'],
  ['none', 'Please contact us if you have questions.', 'pt', 'Não hesite em contactar-nos se tiver dúvidas.'],
  ['none', 'Please contact us if you have questions.', 'ro', 'Nu ezitați să ne contactați dacă aveți întrebări.'],
  ['none', 'Please contact us if you have questions.', 'uk', 'Не соромтеся звертатися до нас, якщо маєте запитання.'],
  ['none', 'Please contact us if you have questions.', 'ar', 'لا تتردد في الاتصال بنا إذا كانت لديك أسئلة.'],
  ['none', 'Please do not hesitate to contact us.', 'es', 'Póngase en contacto con nosotros.'],
]);

findsIn('a price of nothing', [
  ['no main', 'There is no charge.', 'es', 'Este servicio es gratuito.'],
  ['no main', 'There is no charge.', 'it', 'È gratuito.'],
  ['no main', 'There is no charge.', 'ro', 'Este gratuit.'],
  ['no main', 'There is no charge.', 'fr', "C'est gratuit."],
  ['no main', 'You do not have to pay.', 'pt', 'É gratuito.'],
]);

findsIn('two ways to say no', [
  ['no main', 'Smoking is not allowed.', 'ar', 'ممنوع التدخين.'],
  ['no main', 'The surgery is closed on Monday 3 May.', 'es', 'El consultorio no abrirá el lunes 3 de mayo.'],
  ['none', 'The bridge is unsafe.', 'en', 'The bridge is not safe.'],
  ['none', 'The work is unpaid.', 'en', 'The work is not paid.'],
  ['none', 'If you feel unwell, stay at home.', 'en', 'If you do not feel well, stay at home.'],
  ['none', 'It is unsuitable for children.', 'en', 'It is not suitable for children.'],
  ['none', 'The ticket is void.', 'en', 'The ticket is not valid.'],
  ['none', 'Students are exempt from council tax.', 'en', 'Students do not pay council tax.'],
  ['none', 'Attendance is voluntary.', 'en', 'You do not have to come.'],
  ['none', 'Keep off the grass.', 'en', 'Do not walk on the grass.'],
  ['none', 'The lift is out of order.', 'en', 'The lift is not working.'],
]);

findsIn('a not in the next sentence', [
  ['main', 'You do not have to accept the new rent. If you disagree, tell us.', 'es', 'Tiene que aceptar el nuevo alquiler. Si no está de acuerdo, avísenos.'],
  ['main', 'Jurors are not paid. Failure to reply may lead to a fine.', 'en', 'You will be paid. If you do not reply, you may get a fine.'],
  ['none', 'You do not have to accept the new rent. If you disagree, tell us.', 'es', 'No tiene que aceptar el nuevo alquiler. Si no está de acuerdo, avísenos.'],
]);

findsIn('without and nobody', [
  ['main', 'Nobody can evict you without a court order.', 'es', 'Nadie puede desalojarle con una orden judicial.'],
  ['hint', 'Nobody can evict you without a court order.', 'es', 'Pueden desalojarle sin una orden judicial.'],
  ['none', 'No child can travel without a passport.', 'es', 'Ningún niño podrá viajar sin pasaporte.'],
]);

findsIn('words that hint at a no', [
  ['main', 'If your child gets free meals, you do not have to pay.', 'en', 'If your child gets free meals, you have to pay.'],
  ['hint', "Please don't let anybody in without ID.", 'pt', 'Deixe entrar qualquer pessoa sem identificação.'],
  ['main', "You needn't book.", 'es', 'Hace falta reservar.'],
  ['hint', 'It is free, and you do not have to make a decision on the day.', 'es', 'Es gratuita y tiene que tomar una decisión ese mismo día.'],
]);

findsIn('unless', [
  ['hint', 'Unless you reply, we will close the case.', 'es', 'Si responde, cerraremos el caso.'],
  ['none', 'Unless you reply, we will close the case.', 'es', 'Si no responde, cerraremos el caso.'],
]);

findsIn('prohibitions in other words', [
  ['none', 'You must not smoke in the building.', 'en', "You can't smoke in the building."],
  ['none', 'You must not smoke in the building.', 'en', 'You may not smoke in the building.'],
  ['none', 'The tenant must not sublet the property.', 'en', 'You cannot sublet the property.'],
  ['none', 'You must not smoke in the building.', 'en', 'Do not smoke in the building.'],
  ['none', 'Smoking is prohibited in the building.', 'en', 'You are not allowed to smoke in the building.'],
  ['main', 'You must not smoke in the building.', 'en', 'You can smoke in the building.'],
  ['main', 'You must not smoke in the building.', 'en', 'You do not have to smoke in the building.'],
  ['main', 'Smoking is prohibited in the building.', 'en', 'You can smoke in the building.'],
]);

findsIn('duties and advice', [
  ['none', 'You must report any damage within 7 days.', 'en', 'Report any damage as soon as you can, within 7 days.'],
  ['none', 'Tenants must keep the hallway clear.', 'en', 'Keep the hallway clear.'],
  ['hint', 'You must reply.', 'en', 'Please reply.'],
  ['main', 'You must reply.', 'en', 'You should reply.'],
  ['main', 'You must reply.', 'en', 'You may reply.'],
  ['main', 'You will get a letter.', 'en', 'You may get a letter.'],
  ['main', "You'll get a letter.", 'en', 'You may get a letter.'],
  ['main', "You'll need to repay it.", 'en', 'You should repay it.'],
  ['main', 'You must:', 'en', 'You should:'],
  ['main', 'Participation is voluntary.', 'en', 'You have to take part.'],
  ['none', 'You do not usually have to pay.', 'en', 'You usually do not have to pay.'],
]);

findsIn('swaps that rarely matter', [
  ['no main', 'Sale items cannot be returned unless faulty.', 'en', 'You can only return sale items if they are faulty.'],
  ['no main', 'You cannot apply until you are 18.', 'en', 'You can apply only when you are 18.'],
  ['main', 'You must not park here.', 'en', 'You can only park here.'],
  ['main', 'You must not enter unless you have a ticket.', 'en', 'You can enter if you have a ticket.'],
  ['no main', 'Late applications will not be considered.', 'en', "We can't accept late applications."],
  ['no main', 'You will not be charged.', 'en', 'You do not have to pay.'],
  ['no main', 'Documents you will need', 'en', 'What you need to apply'],
  ['no main', 'You may bring a friend.', 'en', 'You can bring a friend.'],
  ['no main', 'We will write to you.', 'en', 'We can write to you.'],
]);
