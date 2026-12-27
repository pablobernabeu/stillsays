import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { likelyLanguage } from '../../src/app/guess.ts';
import { guessLanguage } from '../../src/engine/index.ts';
import { APPOINTMENT } from '../engine/letters.ts';

/** Short notices that share 'de', 'la' and 'un' with Romanian. Where the signs are few, the page asks. */
const NOTICES: [lang: string, guess: string | undefined, text: string][] = [
  ['es', 'es', 'La reunión de padres de la clase de tercero es el jueves 4 de marzo a las 17:00 en la sala de música. La puerta de la calle Mayor abre a las 16:45.'],
  ['es', 'es', 'La visita de la enfermera es el lunes 7 de junio. Traiga la tarjeta de la seguridad social y la carta de la clínica dental.'],
  ['es', undefined, 'Aviso de la compañía de agua: corte de agua en la zona de la plaza de la Iglesia, de 8:00 a 13:00.'],
  ['fr', 'fr', 'La réunion des parents de la classe de troisième a lieu le jeudi 4 mars à 17 h dans la salle de musique de l’école.'],
  ['fr', undefined, 'Prenez un comprimé de 5 mg chaque matin pendant 7 jours. En cas de douleur, appelez la clinique.'],
  ['it', undefined, 'Un laboratorio di cucina. Data: 18 settembre. Luogo: la cucina al piano terra. Un posto costa 6 sterline.'],
];

describe('the guess at the language', () => {
  for (const [lang, guess, text] of NOTICES) {
    test(`does not take a short notice in ${lang} for Romanian: ${text.slice(0, 30)}`, () => assert.equal(likelyLanguage(text), guess));
  }

  test('still finds Romanian', () => {
    assert.equal(likelyLanguage('Ședința cu părinții clasei a treia are loc joi, 4 martie, la ora 17:00, în sala de muzică a școlii.'), 'ro');
    assert.equal(likelyLanguage('Nu trebuie sa platiti nimic pentru vizita. Aduceti cardul de sanatate si o lista cu medicamentele pe care le luati.'), 'ro');
  });

  test('keeps to Romanian where its own letters show it, also in a short text', () => {
    assert.equal(likelyLanguage('Cabinetul este la etajul al doilea, lângă farmacie.'), 'ro');
  });

  test('takes Persian typed with the Arabic forms of its letters for Persian', () => {
    const persian = 'بیمار گرامی، نوبت شما روز سه‌شنبه ساعت ۹ صبح است. لطفاً پانزده دقیقه زودتر بیایید و این نامه و فهرست داروهای خود را همراه بیاورید. اگر نمی‌توانید بیایید، پیش از پنجشنبه با کلینیک تماس بگیرید. گرفتن وقت دیگر رایگان است. می‌توانید تا یک ساعت پیش از آزمایش آب بنوشید، ولی چیزی نخورید. پارکینگ پشت ساختمان است و برای چهار ساعت پولی نمی‌گیرند.';
    assert.ok(persian.length > 300);
    const typed = persian.replaceAll('ی', 'ي').replaceAll('ک', 'ك');
    assert.equal(guessLanguage(typed), 'ar');
    assert.equal(likelyLanguage(typed), 'fa');
    // Arabic writes a few foreign names with such letters.
    assert.equal(likelyLanguage('توجد العيادة بجانب مقهى پاپا وپيتزا پيزانو في المدينة القديمة، والزيارة مجانية لكل عائلة في المنطقة.'), 'ar');
  });

  test('reads letters whose accents were written one by one', () => {
    const vietnamese = 'Vui lòng đến phòng khám lúc chín giờ sáng thứ năm. Quý vị không được ăn trong sáu giờ trước khi khám. Hãy mang theo danh sách thuốc.';
    assert.equal(likelyLanguage(vietnamese.normalize('NFD')), 'vi');
  });

  for (const [lang, letter] of Object.entries(APPOINTMENT)) {
    test(`recognises a letter in ${lang}`, () => assert.equal(likelyLanguage(letter), lang));
  }
});
