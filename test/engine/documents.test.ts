/** What a whole document leads to: warnings, labels, the end of a text, and the rough translation back. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compare, extractFacts, type CompareOptions, type Comparison } from '../../src/engine/index.ts';
import { brief, document, rewrite } from './help.ts';
import { APPOINTMENT, COUNCIL } from './letters.ts';

const translate = (english: string, lang: string, other: string, sentences?: string[]): Comparison => {
  const options: CompareOptions = { mode: 'translation', ...(sentences && { backTranslation: { side: 'other', sentences } }) };
  return compare(document('en', english), document(lang, other), options);
};

/** Invented rules, each with a figure of its own. */
const rules = (count: number, rule: (number: number, pounds: number) => string): string =>
  Array.from({ length: count }, (_, at) => rule(at + 2, at * 3 + 10)).join('\n');
const inEnglish = (number: number, pounds: number): string => `Rule ${number} asks for £${pounds} on this matter.`;
const inSpanish = (number: number, pounds: number): string => `La regla ${number} pide ${pounds} £ por este asunto.`;

describe('documents that do not belong together', () => {
  it('says when both versions are the same', () => {
    for (const result of [rewrite(COUNCIL.formal, COUNCIL.formal), translate(APPOINTMENT.en, 'es', APPOINTMENT.en)]) {
      assert.deepEqual([result.warnings, result.findings], [[{ kind: 'identical' }], []]);
    }
  });

  it('says when they seem to be about different things', () => {
    const office = 'The office opens at 9am.\nBring 3 photos by 5 May.\nCall 020 7946 0958.\nWe are at 12 Mill Lane.\nThe fee is £40.';
    const cats = 'Los gatos duermen 16 horas.\nEl tren sale a las 7:15.\nHay 8 gatos en casa.\nEl 6 de junio llueve.\nCuesta 25 €.';
    assert.deepEqual(translate(office, 'es', cats).warnings.map(({ kind }) => kind), ['unrelated']);
  });

  it('reports a text that stops early once, with its place', () => {
    const { warnings, findings } = translate(rules(30, inEnglish), 'es', rules(17, inSpanish));
    assert.deepEqual(warnings, [{ kind: 'cut-off', side: 'other', lastPair: 16, missing: 13 }]);
    assert.deepEqual(findings.map(({ strength, check, change, original }) => [strength, check, change, original.length]), [
      ['strong', 'passage', 'missing', 13],
    ]);
  });

  it('says nothing of the kind about a right version', () => {
    for (const lang of ['es', 'pl', 'ar', 'ur'] as const) {
      assert.deepEqual(translate(APPOINTMENT.en, lang, APPOINTMENT[lang]).warnings, [], lang);
    }
    assert.deepEqual(rewrite(COUNCIL.formal, COUNCIL.plain).warnings, []);
  });
});

describe('titles, labels and closing words', () => {
  const english = `# Your dental appointment
Dear Mr Khan,
Your appointment is on Tuesday 4 May 2027 at 9.30am.
Please bring your glasses.
# Opening times
| Monday
| 9am to 5pm
| Due by
Yours sincerely,
Kind regards,
Headteacher`;
  const spanish = `# Su cita con el dentista
Estimado Sr. Khan:
Su cita es el martes 4 de mayo de 2027 a las 9:30.
Traiga sus gafas.
# Horario
| Lunes
| De 9:00 a 17:00
| Fecha límite
Atentamente,
Un cordial saludo,
Directora`;
  /** As a small model words it, so that closing words come back unrecognisable. */
  const rough = [
    'Your appointment with the dentist', 'Dear Mr Khan:', 'Your appointment is on Tuesday 4 May 2027 at 9:30.', 'Bring your glasses.',
    'Schedule', 'Monday', 'From 9:00 to 17:00', 'Limit date', 'Carefully,', 'A cordial greeting,', 'Director',
  ];

  it('are never missing passages of a faithful letter', () => {
    assert.deepEqual(translate(english, 'es', spanish, rough).findings, []);
  });

  it('are only hints when they are truly gone', () => {
    const shorter = spanish.replace('Un cordial saludo,\n', '');
    const { findings } = translate(english, 'es', shorter, rough.toSpliced(9, 1));
    assert.deepEqual(findings.filter(({ strength }) => strength === 'strong'), []);
  });

  it('leave room for a sentence with a deadline that is gone', () => {
    const shorter = spanish.replace('Su cita es el martes 4 de mayo de 2027 a las 9:30.\n', '');
    const { findings } = translate(english, 'es', shorter, rough.toSpliced(2, 1));
    assert.deepEqual(brief(findings), ['strong passage missing Your appointment is on Tuesday 4 May 2027 at 9.30am.']);
  });
});

describe('numbers of clauses', () => {
  const contract = `1. Rent
1.1 The tenant shall pay the rent of £875 on the first day of each month.
1.2 The tenant shall pay a deposit of £1,009 on signing this agreement.
2. Ending the tenancy
2.1 The tenant shall return all keys by 12 noon on the last day.`;
  const plain = (deposit: string): string => `# Rent
You pay £875 rent on the first day of each month.
You pay a deposit of ${deposit} when you sign.
# Ending the tenancy
Return all keys by 12 noon on the last day.`;

  it('are no facts, so a changed amount stands alone', () => {
    const figures = (deposit: string): string[] =>
      brief(rewrite(contract, plain(deposit)).findings.filter(({ check }) => check === 'number'));
    assert.deepEqual(figures('£1,009'), []);
    assert.deepEqual(figures('£1,090'), ['strong number changed £1,009 > £1,090']);
  });

  it('may be counted anew', () => {
    const anew = contract.replaceAll(/^(\d)(?=\.)/gm, (number) => String(Number(number) + 3));
    assert.deepEqual(rewrite(contract, anew).findings, []);
  });
});

describe('values in exchanged places', () => {
  it('are found when each stands in a sentence of its own', () => {
    const { findings } = translate(
      'The course starts on 4 March.\nIt ends on 9 June.',
      'es',
      'El curso empieza el 9 de junio.\nTermina el 4 de marzo.',
    );
    assert.deepEqual(findings.map(({ strength, check }) => `${strength} ${check}`), ['strong date', 'strong date']);
  });
});

describe('the rough translation back into English', () => {
  it('turns a hint of the rules into a main finding', () => {
    // 'Free' may itself say that nobody has to pay, so the word lists alone are not sure.
    const english = 'If your child receives free school meals, you do not have to pay.';
    const polish = 'Jeśli Państwa dziecko korzysta z bezpłatnych posiłków w szkole, muszą Państwo zapłacić.';
    assert.deepEqual(brief(translate(english, 'pl', polish).findings), ['weak negation missing not']);
    const both = translate(english, 'pl', polish, ['If your child enjoys free meals at school, you must pay.']);
    assert.deepEqual(brief(both.findings), ['strong negation missing not']);
  });

  it('never makes a main finding weaker when both point the same way', () => {
    for (const rough of ['You have to decide today.', 'You are free to decide today.']) {
      const { findings } = translate('You do not have to decide today.', 'es', 'Tiene que decidir hoy.', [rough]);
      assert.deepEqual(brief(findings), ['strong negation missing not'], rough);
    }
  });

  it('may word a limit in another way', () => {
    const [english, spanish] = ['Do not take more than 2 tablets in 24 hours.', 'No tome más de 2 comprimidos en 24 horas.'];
    assert.deepEqual(translate(english, 'es', spanish, ['Take no more than 2 tablets in 24 hours.']).findings, []);
  });
});

describe('very long documents', () => {
  it('are refused with a clear error, not after minutes', () => {
    const long = document('en', rules(5_001, inEnglish));
    assert.throws(() => compare(long, long, { mode: 'rewrite' }), RangeError);
  });
});

describe('the memory for facts', () => {
  it('keeps languages apart', () => {
    const value = (lang: string): string | undefined => extractFacts('3.500', lang)[0]?.value;
    assert.deepEqual([value('en'), value('es'), value('en')], ['3.5', '3500', '3.5']);
  });

  it('cannot be altered from outside', () => {
    const text = 'Pay £40 by 5 May.';
    const first = extractFacts(text, 'en');
    first.length = 0;
    assert.equal(extractFacts(text, 'en').length, 2);
  });
});
