import assert from 'node:assert/strict';
import { it } from 'node:test';
import { guessLanguage } from '../../src/engine/index.ts';
import { APPOINTMENT } from './letters.ts';

for (const [lang, letter] of Object.entries(APPOINTMENT)) {
  it(`recognises a letter in ${lang}`, () => assert.equal(guessLanguage(letter), lang));
}

const SENTENCES: [lang: string, text: string][] = [
  ['fr', "Vous ne devez pas manger avant l'examen, mais vous pouvez boire de l'eau."],
  ['pt', 'Você não pode comer antes do exame, mas pode beber água.'],
  ['it', "Non deve mangiare prima dell'esame, ma può bere acqua fino alle sette."],
  ['ro', 'Nu trebuie să mâncați înainte de examinare, dar puteți bea apă.'],
  ['tr', 'Muayeneden önce yemek yememelisiniz, ancak su içebilirsiniz.'],
  ['de', 'Sie dürfen vor der Untersuchung nichts essen, aber Sie können Wasser trinken.'],
  ['so', 'Waa in aadan wax cunin ka hor baaritaanka, laakiin waxaad cabbi kartaa biyo.'],
  ['uk', 'Не можна їсти перед обстеженням, але можна пити воду.'],
  ['fa', 'قبل از آزمایش نباید چیزی بخورید، ولی می‌توانید آب بنوشید.'],
  ['ps', 'د معاینې دمخه باید څه ونه خورئ، خو اوبه څښلی شئ.'],
  ['ckb', 'پێش پشکنینەکە نابێت هیچ بخۆیت، بەڵام دەتوانیت ئاو بخۆیتەوە.'],
  ['hi', 'जाँच से पहले कुछ न खाएं, लेकिन आप पानी पी सकते हैं।'],
  ['bn', 'পরীক্ষার আগে কিছু খাবেন না, তবে পানি পান করতে পারেন।'],
  ['pa', 'ਜਾਂਚ ਤੋਂ ਪਹਿਲਾਂ ਕੁਝ ਨਾ ਖਾਓ, ਪਰ ਤੁਸੀਂ ਪਾਣੀ ਪੀ ਸਕਦੇ ਹੋ।'],
  ['zh', '检查前请不要进食，但可以喝水。'],
];

for (const [lang, text] of SENTENCES) {
  it(`recognises a sentence in ${lang}`, () => assert.equal(guessLanguage(text), lang));
}

it('does not guess from too little', () => {
  for (const text of ['', '12 345', '???', 'a@example.org', 'OK', 'Dr Singh']) assert.equal(guessLanguage(text), undefined, text);
});

it('does not take a web address for language', () => {
  assert.equal(guessLanguage('Не можна їсти. https://www.example.org/the/and/of/you/that'), 'uk');
});
