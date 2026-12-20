import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compare, ENGINE_VERSION } from '../../src/engine/index.ts';
import type { CheckRun, CompareOptions, LangCode } from '../../src/engine/index.ts';
import { brief, document, pairOf, rewrite } from './help.ts';

type Case = [english: string, lang: LangCode, other: string, findings?: string[]];

function check(cases: Case[]): void {
  for (const [english, lang, other, findings = []] of cases) {
    it(`${english} / ${other}`, () => assert.deepEqual(brief(pairOf(english, lang, other).findings), findings));
  }
}

describe('figures that agree', () => {
  check([
    ['It costs £1,234.50.', 'es', 'Cuesta 1.234,50 £.'],
    ['We helped 2.8 million people.', 'es', 'Ayudamos a 2,8 millones de personas.'],
    ['We helped 2.8 million people.', 'hi', 'हमने २८ लाख लोगों की मदद की।'],
    ['It costs 142 million rupees.', 'ur', 'اس کی لاگت ۱۴ کروڑ ۲۰ لاکھ روپے ہے۔'],
    ['We helped 123,456 people.', 'bn', 'আমরা ১,২৩,৪৫৬ জনকে সাহায্য করেছি।'],
    ['Come in five days.', 'pl', 'Proszę przyjść za 5 dni.'],
    ['Come in 14 days.', 'ar', 'تعال خلال أربعة عشر يوما.'],
    ['Come in two weeks.', 'ar', 'تعال خلال أسبوعين.'],
    ['Come within a fortnight.', 'es', 'Venga en un plazo de 15 días.'],
    ['The 1990s were hard.', 'es', 'Los años 90 fueron difíciles.'],
    ['The 21st century began.', 'fr', 'Le XXIe siècle a commencé.'],
    ['They won 3-1.', 'ar', 'فازوا ٣-١.'],
    ['Born on 2,1968.', 'es', 'Nació el 2 de 1968.'],
    ['One of you may come.', 'es', 'Uno de ustedes puede venir.'],
    ['About 25% came.', 'tr', 'Yaklaşık %25 geldi.'],
    ['Call 020 7946 0958.', 'ar', 'اتصل على ٠٢٠٧٩٤٦٠٩٥٨.'],
  ]);
});

describe('figures that differ', () => {
  check([
    ['Come in 12 days.', 'es', 'Venga en 21 días.', ['strong number changed 12 > 21']],
    ['Come in twelve days.', 'es', 'Venga en 21 días.', ['strong number changed twelve > 21']],
    ['It costs £1,234.50.', 'pl', 'Koszt to 1 235,50 £.', ['strong number changed £1,234.50 > 1 235,50 £']],
    ['We helped 2.8 million people.', 'hi', 'हमने २.८ लाख लोगों की मदद की।', ['strong number changed 2.8 million > २.८ लाख']],
    ['They won 1-0.', 'es', 'Ganaron 1-1.', ['strong number changed 0 > 1']],
    ['Call 020 7946 0958.', 'es', 'Llame al 020 7946 0985.', ['strong number changed 020 7946 0958 > 020 7946 0985']],
    ['Your reference is 9434765919.', 'es', 'Su referencia es 9434765918.', ['strong number changed 9434765919 > 9434765918']],
    ['Card 49291234567890123.', 'es', 'Tarjeta 49291234567890124.', ['strong number changed 49291234567890123 > 49291234567890124']],
    ['Card 49291234567890123.', 'es', 'Tarjeta 49291234567890123.'],
    ['Take 5 pills.', 'ar', 'خذ ٥٠ حبة.', ['strong number changed 5 > ٥٠']],
    ['Bring 3 letters and 4 photos.', 'fr', 'Apportez 3 lettres et des photos.', ['weak number missing 4']],
    ['Bring your letters.', 'fr', 'Apportez vos 3 lettres.', ['weak number added 3']],
    ['Pay within 14 days.', 'de', 'Zahlen Sie innerhalb von 41 Tagen.', ['strong number changed 14 > 41']],
  ]);

  it('reports one fact once', () => {
    const { findings } = pairOf('Pay £20 by 5 May or £30 by 9 June.', 'es', 'Pague 20 £ antes del 5 de mayo o 35 £ antes del 8 de junio.');
    assert.deepEqual(brief(findings), ['strong number changed £30 > 35 £', 'strong date changed 9 June > 8 de junio']);
  });
});

describe('dates and times', () => {
  check([
    ['Come on 6 April 2026.', 'es', 'Venga el 06/04/2026.'],
    ['Come on 6 April 2026.', 'ar', 'تعال يوم ٦ نيسان ٢٠٢٦.'],
    ['Come at 5.30pm.', 'fr', 'Venez à 17h30.'],
    ['Come at 5.30pm.', 'pl', 'Proszę przyjść o godz. 17.30.'],
    ['Come at 5.30pm.', 'hi', 'शाम ५:३० बजे आएं।'],
    ['Come at noon.', 'es', 'Venga a las 12:00.'],
    ['Come on 6 April 2026.', 'es', 'Venga el 6 de mayo de 2026.', ['strong date changed 6 April 2026 > 6 de mayo de 2026']],
    ['Come on 6 April.', 'ur', 'آپ ۸ اپریل کو آئیں۔', ['strong date changed 6 April > ۸ اپریل']],
    ['Come at 5.30pm.', 'fr', 'Venez à 18h30.', ['strong time changed 5.30pm > 18h30']],
    ['Come at 9am.', 'es', 'Venga a las 21:00.', ['strong time changed 9am > 21:00']],
    ['Come in May.', 'es', 'Venga pronto.', ['weak date missing May']],
    ['Mrs May may come.', 'es', 'La señora May puede venir.'],
  ]);
});

describe('conversions', () => {
  check([
    ['It is 10 miles away.', 'es', 'Está a 16 kilómetros.', ['weak number changed 10 > 16 (likely-conversion)']],
    ['He weighs 200 pounds.', 'fr', 'Il pèse 91 kilos.', ['weak number changed 200 pounds > 91 (likely-conversion)']],
    ['It was 98°F.', 'pl', 'Było 37°C.', ['weak number changed 98 > 37 (likely-conversion)']],
    ['He is 6 ft 2.', 'es', 'Mide 1,88 m.', ['weak number changed 6 > 1,88 (likely-conversion)']],
    ['It is 10 miles away.', 'es', 'Está a 61 kilómetros.', ['strong number changed 10 > 61']],
  ]);
});

describe('links', () => {
  check([
    ['See www.nhs.uk/flu.', 'es', 'Visite https://www.nhs.uk/flu/.'],
    ['See www.nhs.uk/flu.', 'ur', 'دیکھیں www.nhs.uk/flue۔', ['strong link changed www.nhs.uk/flu > www.nhs.uk/flue']],
    ['Write to a.b@example.org.', 'ar', 'اكتب إلى ab@example.org.', ['strong link changed a.b@example.org > ab@example.org']],
    ['See www.nhs.uk/flu.', 'es', 'Visite nuestra página.', ['weak link missing www.nhs.uk/flu']],
    ['See our page.', 'es', 'Visite www.nhs.uk/flu.', ['weak link added www.nhs.uk/flu']],
  ]);

  it('follows a link to another paragraph', () => {
    const { findings } = compare(
      document('en', 'See example.org/a today.\nCall us.\nWrite to us.\nCome early.'),
      document('es', 'Venga hoy.\nLlámenos.\nEscríbanos.\nVenga temprano: example.org/a'),
      { mode: 'translation' },
    );
    assert.deepEqual(brief(findings), []);
  });
});

describe('facts that moved to the next sentence', () => {
  it('are not lost', () => {
    const { findings } = compare(
      document('en', 'Your visit is on 6 April.\nBring 3 letters.'),
      document('es', 'Le esperamos.\nTraiga 3 cartas el 6 de abril.'),
      { mode: 'translation' },
    );
    assert.deepEqual(brief(findings), []);
  });
});

describe('negation by rules', () => {
  check([
    ['Do not eat before the test.', 'es', 'No coma antes de la prueba.'],
    ['Do not eat before the test.', 'es', 'Coma antes de la prueba.', ['strong negation missing not']],
    ['Eat before the test.', 'ar', 'لا تأكل قبل الفحص.', ['strong negation added لا']],
    ['Do not eat before the test.', 'pl', 'Proszę jeść przed badaniem.', ['strong negation missing not']],
    ['Do not eat before the test.', 'hi', 'जांच से पहले खाएं।', ['strong negation missing not']],
    ['Do not eat before the test.', 'ur', 'ٹیسٹ سے پہلے کھائیں۔', ['strong negation missing not']],
    ['Nobody came.', 'es', 'No vino nadie.'],
    ['He is unable to come.', 'es', 'No puede venir.'],
    ['Do not take these tablets unless told.', 'fr', 'Ne prenez pas ces comprimés sauf avis contraire.'],
    ['He failed the test.', 'es', 'No aprobó el examen.', ['weak negation added No']],
    ['Do not eat and do not drink.', 'es', 'No coma y beba.', ['weak negation changed not, not > No (count-differs)']],
  ]);

  it('does not run for a language without a tested word list', () => {
    const { findings, checks } = pairOf('Do not eat.', 'de', 'Essen Sie.');
    assert.deepEqual(findings, []);
    assert.deepEqual(checks.find((run) => run.check === 'negation'), { check: 'negation', ran: false, reason: 'no-word-list' });
  });
});

describe('negation by back-translation', () => {
  const translated = (other: string, sentence: string, lang = 'so') =>
    pairOf('Do not eat before the test.', lang, other, { mode: 'translation', backTranslation: { side: 'other', sentences: [sentence] } });

  it('compares both sides in English', () => {
    assert.deepEqual(translated('Ha cunin baaritaanka ka hor.', "Don't eat before the test.").findings, []);
    const [finding] = translated('Cun baaritaanka ka hor.', 'Eat before the test.').findings;
    assert.deepEqual([finding!.check, finding!.change, finding!.strength, finding!.basis], ['negation', 'missing', 'strong', 'back-translation']);
    assert.deepEqual(finding!.original, [{ segment: 0, start: 3, end: 6 }]);
  });

  it('points at the whole passage when its own negation is not known', () => {
    const result = pairOf('Eat before the test.', 'so', 'Ha cunin baaritaanka ka hor.', {
      mode: 'translation', backTranslation: { side: 'other', sentences: ["Don't eat before the test."] },
    });
    assert.deepEqual(result.findings[0]!.other, [{ segment: 0, start: 0, end: 28 }]);
  });

  it('notices a lost \'not only\' once, also when the rules saw it already', () => {
    const [english, spanish] = ['It is not only for adults.', 'Es solo para adultos.'];
    assert.deepEqual(brief(pairOf(english, 'es', spanish).findings), ['weak negation missing not only']);
    const options: CompareOptions = { mode: 'translation', backTranslation: { side: 'other', sentences: ['It is only for adults.'] } };
    assert.deepEqual(brief(pairOf(english, 'es', spanish, options).findings), ['weak negation missing not only']);
  });

  it('refuses a translation that does not fit the sentences', () => {
    assert.throws(
      () => pairOf('One.', 'es', 'Uno.', { mode: 'translation', backTranslation: { side: 'other', sentences: [] } }),
      RangeError,
    );
  });

  it('needs English on the other side', () => {
    const { checks, findings } = compare(document('es', 'No coma.'), document('pl', 'Proszę jeść.'), {
      mode: 'translation', backTranslation: { side: 'other', sentences: ['Please eat.'] },
    });
    assert.deepEqual(brief(findings), ['strong negation missing No']);
    assert.deepEqual(checks.find((run) => run.check === 'negation'), { check: 'negation', ran: true, basis: 'rules' });
  });

  it('finds a sentence that was left out', () => {
    const result = compare(
      document('en', 'Bring your letter. Do not drive home. A friend must collect you.'),
      document('es', 'Traiga su carta. Un amigo debe recogerlo.'),
      { mode: 'translation', backTranslation: { side: 'other', sentences: ['Bring your letter.', 'A friend must pick you up.'] } },
    );
    assert.deepEqual(brief(result.findings), ['strong passage missing Do not drive home.']);
    assert.equal(result.findings[0]!.basis, 'back-translation');
  });
});

describe('rewrites', () => {
  const cases: [string, string, string[]?][] = [
    ['You must reply by 5 May.', 'You need to reply by 5 May.'],
    ['You must reply by 5 May.', 'You should reply by 5 May.', ['strong obligation changed must > should']],
    ['You must reply by 5 May, or you can call.', 'You can reply by 5 May, or you can call.', ['weak obligation missing must']],
    ['You must not eat.', 'You do not have to eat.', ['strong obligation changed must not > not have to']],
    ['You may bring a friend.', 'You can bring a friend.'],
    ['You will get a letter.', 'We send you a letter.'],
    ['You must reply.', 'Please reply.', ['weak obligation missing must']],
    ['Payment is due within thirty days.', 'Pay within 30 days.'],
    ['Do not park here.', 'Park here.', ['strong negation missing not']],
    ['Failure to pay may result in a fine.', 'If you do not pay, you may get a fine.'],
    ['Do not come unless we call.', 'Do not come if we do not call.'],
    ['Come unless we call.', 'Come if we call.', ['weak negation missing unless']],
    ['It is not just for adults.', 'It is just for adults.', ['weak negation missing not just']],
  ];
  for (const [before, after, findings = []] of cases) {
    it(`${before} / ${after}`, () => assert.deepEqual(brief(pairOf(before, 'en', after, { mode: 'rewrite' }).findings), findings));
  }

  it('gives little weight to a greeting that was dropped, and more to a deadline', () => {
    const rest = 'Bring the green form to our office.\nOur staff will gladly check your answers.';
    assert.deepEqual(brief(rewrite(`Thank you for your kind letter.\n${rest}`, rest).findings), ['weak passage missing Thank you for your kind letter.']);
    assert.deepEqual(brief(rewrite(`The deadline is 5 May.\n${rest}`, rest).findings), ['strong passage missing The deadline is 5 May.']);
  });
});

describe('checks that ran', () => {
  const runs = (checks: CheckRun[]): string =>
    checks.map(({ check: name, ran, basis, reason }) => `${name} ${ran ? basis : reason}`).join(', ');
  const four = 'One.\nTwo.\nThree.\nFour.';
  const on = (lang: LangCode, text = four) => compare(document('en', four), document(lang, text), { mode: 'translation' }).checks;

  it('are listed with their basis or the reason for leaving them out', () => {
    assert.equal(runs(on('es')), 'number rules, date rules, time rules, link rules, negation rules, obligation rewrite-only, passage rules');
    assert.equal(runs(on('de')), 'number rules, date no-word-list, time rules, link rules, negation no-word-list, obligation rewrite-only, passage rules');
    assert.equal(runs(on('es', 'Uno.')), 'number rules, date rules, time rules, link rules, negation rules, obligation rewrite-only, passage needs-translation');
    assert.equal(runs(rewrite(four, four).checks), 'number rules, date rules, time rules, link rules, negation rules, obligation rules, passage rules');
    const sentences = ['One.', 'Two.', 'Three.', 'Four.'];
    const translated = compare(document('en', four), document('so', four), { mode: 'translation', backTranslation: { side: 'other', sentences } });
    assert.equal(runs(translated.checks), 'number rules, date rules, time rules, link rules, negation back-translation, obligation rewrite-only, passage back-translation');
  });
});

it('works when the original is not in English', () => {
  const result = compare(document('es', 'Venga el 6 de abril. No coma.'), document('en', 'Come on 8 April. Eat.'), { mode: 'translation' });
  assert.deepEqual(brief(result.findings), ['strong date changed 6 de abril > 8 April', 'strong negation missing No']);
});

it('gives every finding its own id', () => {
  const { findings } = pairOf('Pay £20 by 5 May and do not eat.', 'es', 'Pague 30 £ antes del 6 de mayo y coma.');
  assert.equal(new Set(findings.map((finding) => finding.id)).size, 3);
});

it('has a version', () => assert.match(ENGINE_VERSION, /^\d+\.\d+\.\d+$/));
