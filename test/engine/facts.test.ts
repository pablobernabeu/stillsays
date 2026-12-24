import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractFacts } from '../../src/engine/index.ts';
import type { LangCode } from '../../src/engine/index.ts';
import { values } from './help.ts';

type Case = [lang: LangCode, text: string, facts: string[]];

const FIGURES = ['number', 'money', 'percentage', 'date', 'time', 'phone', 'link', 'email'] as const;

function check(cases: Case[]): void {
  for (const [lang, text, facts] of cases) {
    it(`${lang}: ${text}`, () => assert.deepEqual(values(text, lang, [...FIGURES]), facts));
  }
}

describe('figures', () => {
  check([
    ['en', 'We helped 1,234 people and 2.8 million visitors.', ['number 1234', 'number 2800000']],
    ['en', 'About £125m, or £1.5bn over 3 to 5 years.', ['money 125000000', 'money 1500000000', 'number 3', 'number 5']],
    ['en', 'It costs 5p, $20 or 30 euros.', ['money 0.05', 'money 20', 'money 30']],
    ['en', 'Between 10% and 15 per cent.', ['percentage 10%', 'percentage 15%']],
    ['en', 'Wait 2½ hours on the 3rd floor.', ['number 2.5', 'number 3']],
    ['en', 'Form P45 for the H1N1 vaccine.', ['number P45', 'number H1N1']],
    ['en', 'Two hundred and six people, thirty-five of them children.', ['number 206', 'number 35']],
    ['es', 'Pague 1.234,50 € por ciento veinte libros.', ['money 1234.5', 'number 120']],
    ['fr', 'Payez 1 234,50 € pour 25 % du total.', ['money 1234.5', 'percentage 25%']],
    ['pt', 'Pague R$ 1.234,50 ou 12 mil reais.', ['money 1234.5', 'money 12000']],
    ['it', 'Più di 3 milioni di persone.', ['number 3000000']],
    ['pl', 'Opłata 1 234,50 zł za dwadzieścia pięć osób.', ['money 1234.5', 'number 25']],
    ['ro', 'Plătiți 1.234,50 lei.', ['money 1234.5']],
    ['uk', 'Сплатіть 1 234,50 грн.', ['money 1234.5']],
    ['tr', 'On iki gün içinde %25 indirim.', ['number 12', 'percentage 25%']],
    ['ar', 'ادفع ١٬٢٣٤٫٥٠ جنيه خلال أربعة عشر يوما.', ['money 1234.5', 'number 14']],
    ['ar', 'حوالي ٢٥٪ من خمسة وعشرين شخصا.', ['percentage 25%', 'number 25']],
    ['hi', 'लागत १४ करोड़ २० लाख रुपये है।', ['money 142000000']],
    ['hi', 'कुल १,२३,४५६ लोग।', ['number 123456']],
    ['ur', 'لاگت ۱۴ کروڑ ۲۰ لاکھ روپے ہے۔', ['money 142000000']],
    ['bn', 'মোট ১,২৩,৪৫৬ টাকা।', ['money 123456']],
    ['bn', 'প্রায় ২৮ লাখ মানুষ।', ['number 2800000']],
  ]);
});

describe('dates and times', () => {
  check([
    ['en', 'Come on 6 April 2026 at 5.30pm.', ['date 2026-04-06', 'time 17:30']],
    ['en', 'Come on April 6th, 2026 from 9am to 12:15.', ['date 2026-04-06', 'time 09:00', 'time 12:15']],
    ['en', 'Due 06/04/2026 or 2026-04-06.', ['date 2026-04-06', 'date 2026-04-06']],
    ['en', 'Due 04/23/2026.', ['date 2026-04-23']],
    ['es', 'Venga el 6 de abril de 2026 a las 17:30 h.', ['date 2026-04-06', 'time 17:30']],
    ['fr', 'Venez le 1er mai à 17h30 ou à 9 h.', ['date --05-01', 'time 17:30', 'time 09:00']],
    ['pl', 'Wizyta 6 kwietnia 2026 r. o godz. 17.30.', ['date 2026-04-06', 'time 17:30']],
    ['it', 'Venga il 6 aprile 2026 alle 17.30.', ['date 2026-04-06', 'time 17:30']],
    ['tr', "6 Nisan 2026 saat 17.30'da gelin.", ['date 2026-04-06', 'time 17:30']],
    ['ar', 'موعدك يوم ٦ أبريل ٢٠٢٦ الساعة ٥:٣٠ مساءً.', ['date 2026-04-06', 'time 17:30']],
    ['ar', 'في ٦ تشرين الأول/أكتوبر ٢٠٢٦', ['date 2026-10-06']],
    ['hi', 'मुलाकात ६ अप्रैल २०२६ को १७:३० बजे है।', ['date 2026-04-06', 'time 17:30']],
    ['ur', 'ملاقات ۶ اپریل ۲۰۲۶ کو ۱۷:۳۰ بجے ہے۔', ['date 2026-04-06', 'time 17:30']],
    ['bn', 'সাক্ষাৎ ৬ এপ্রিল ২০২৬।', ['date 2026-04-06']],
  ]);

  it('reads raised minutes as a time only where the words beside them show one', () => {
    assert.deepEqual(values('Wizyta o godz. 10¹⁵.', 'pl'), ['time 10:15']);
    assert.deepEqual(values('Czynne 8³⁰–16⁰⁰.', 'pl'), ['time 08:30', 'time 16:00']);
    assert.deepEqual(values('Próbka zawiera 10¹⁵ cząstek.', 'pl'), ['number 10']);
    assert.deepEqual(values('Od 10¹⁰ do 10¹⁵ cząstek.', 'pl'), ['number 10', 'number 10']);
    assert.deepEqual(values('Bilety: 4⁵⁰–6⁵⁰ zł.', 'pl'), ['number 4', 'number 6']);
  });

  it('takes two hours and two hours o\'clock apart in French', () => {
    assert.deepEqual(values('Attendez 2 h.', 'fr', [...FIGURES]), ['number 2']);
  });
});

describe('words that only look like months', () => {
  check([
    ['en', 'Mrs May may visit in May.', ['date --05']],
    ['en', 'May I help you? May we call on 4 May?', ['date --05-04']],
    ['en', 'Protesters march on, and the march ended.', []],
    ['en', 'The march is on 3 March.', ['date --03-03']],
    ['en', 'An august visitor came in August.', ['date --08']],
    ['en', 'April Jones came with June Smith.', []],
    ['pl', 'Maj Kowalska przyjdzie 4 maja.', ['date --05-04']],
  ]);
});

describe('scores, ranges and codes', () => {
  check([
    ['en', 'They won 3-1 and later 38:17.', ['number 3', 'number 1', 'number 38', 'number 17']],
    ['en', 'Read pages 12-15 in the 2024-25 guide.', ['number 12', 'number 15', 'number 2024', 'number 25']],
    ['en', 'Version 3.5.2', ['number 3.5.2']],
    ['en', 'Born on 2,1968.', ['number 2.1968']],
  ]);
});

describe('links, addresses and telephone numbers', () => {
  check([
    ['en', 'See https://www.nhs.uk/flu/), or (www.gov.uk/pip).', ['link nhs.uk/flu', 'link gov.uk/pip']],
    ['en', 'Read "example.org/a_(b)"; then call.', ['link example.org/a_(b)']],
    ['en', 'Write to Help.Desk@Example.org.', ['email help.desk@example.org']],
    ['en', 'A broken htps://example.org/x link', ['link htps://example.org/x']],
    ['en', 'Call 020 7946 0958 or +44 20 7946 0958.', ['phone 02079460958', 'phone +442079460958']],
    ['ar', 'زوروا www.example.org/ar، أو اكتبوا إلى a@example.org.', ['link example.org/ar', 'email a@example.org']],
    ['ur', 'دیکھیں example.org/ur۔', ['link example.org/ur']],
    ['zh', '请看www.example.org/zh。', ['link example.org/zh']],
    ['en', 'Come early.Bring a letter.', []],
  ]);

  it('keeps the case of a path, which may matter', () => {
    assert.deepEqual(values('www.Example.org/Form', 'en'), ['link example.org/Form']);
  });
});

describe('languages without a word list', () => {
  check([
    ['de', 'Am 06.04.2026 um 17:30 Uhr, 1.234,50 EUR, www.example.de/a', ['date 2026-04-06', 'time 17:30', 'money 1234.5', 'link example.de/a']],
    ['zh', '费用１２３元，a@example.org', ['number 123', 'email a@example.org']],
    ['th', 'โทร ๐๒ ๑๒๓ ๔๕๖๗', ['phone 021234567']],
    ['xx', '12 34', ['number 12', 'number 34']],
  ]);

  it('reads no negation there', () => {
    assert.deepEqual(values('Nicht essen.', 'de'), []);
  });
});

describe('negation', () => {
  const cases: Case[] = [
    ['en', "Do not eat. You can't drive. Nobody came without a letter.", ['not', 'not', 'nobody', 'without']],
    ['en', 'Not only adults may apply, and no more than 5 at once, whether or not they work.', []],
    ['en', 'Tell us whether you agree or not.', []],
    ['en', 'Keep it or not keep it.', ['not']],
    ['en', 'Flat No. 5', []],
    ['es', 'No vino nadie.', ['no']],
    ['es', 'Nadie vino.', ['nadie']],
    ['es', 'No solo adultos, sin embargo.', []],
    ['fr', 'Vous ne devez jamais venir.', ['ne']],
    ['fr', "Il n'y a que deux places.", []],
    ['it', 'Se non hai la lettera, non venire.', ['non', 'non']],
    ['pl', 'Nie tylko dorośli. Nie wolno jeść.', ['nie']],
    ['ar', 'لا تأكل قبل الفحص.', ['لا']],
    ['ar', 'لا يزال المكتب مفتوحا.', []],
    ['hi', 'खाना न खाएं।', ['न']],
    ['ur', 'کھانا نہ کھائیں۔', ['نہ']],
    ['bn', 'খাবেন না।', ['না']],
    ['uk', 'Не їжте.', ['не']],
  ];
  for (const [lang, text, words] of cases) {
    it(`${lang}: ${text}`, () => assert.deepEqual(values(text, lang, ['negation']), words.map((word) => `negation ${word}`)));
  }
});

describe('obligation words and conditions in English', () => {
  const cases: [text: string, facts: string[]][] = [
    ['You must reply within 14 days.', ['obligation must', 'condition within']],
    ["You don't have to pay unless we ask.", ['obligation need not', 'condition unless']],
    ['You have to come before noon, but you may bring a friend.', ['obligation must', 'condition before', 'obligation may']],
    ['You should rest, and you can call us if needed.', ['obligation should', 'obligation can', 'condition if']],
    ['You cannot park here.', ['obligation can']],
    // 'Can' without its 'not' would say the opposite.
    ['You are unable to park here, and smoking is prohibited.', []],
    ['Only adults, up to 5 at most, at least 2.', ['condition only', 'condition up to', 'condition at most', 'condition at least']],
    ['The will of the people fills a can of beans in May.', []],
    ['Should you disagree, tell us.', []],
    ['We need to see your letter.', []],
  ];
  for (const [text, facts] of cases) {
    it(text, () => assert.deepEqual(values(text, 'en', ['obligation', 'condition']), facts));
  }

  it('reads them in no other language', () => {
    assert.deepEqual(values('Usted must venir', 'es', ['obligation', 'condition']), []);
  });
});

it('quotes the text as written and in reading order', () => {
  const text = 'اتصل بالرقم ٠٢٠ ٧٩٤٦ ٠٩٥٨ قبل ٦ أبريل ٢٠٢٦، ولا تَدفع ٥٠٪.';
  const facts = extractFacts(text, 'ar');
  assert.deepEqual(facts.map((fact) => fact.text), ['٠٢٠ ٧٩٤٦ ٠٩٥٨', '٦ أبريل ٢٠٢٦', 'لا', '٥٠٪']);
  for (const fact of facts) assert.equal(text.slice(fact.start, fact.end), fact.text);
});

it('finds nothing in an empty text', () => {
  for (const lang of ['en', 'ar', 'xx', '']) assert.deepEqual(extractFacts('', lang), []);
});
