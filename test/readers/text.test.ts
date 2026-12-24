import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Block, LangCode } from '../../src/engine/types.ts';
import { ReadError, readText } from '../../src/readers/index.ts';

function kinds(text: string, lang = 'en'): [Block['kind'], string][] {
  return readText(text, lang).blocks.map((block) => [block.kind, block.text]);
}

function texts(text: string, lang = 'en'): string[] {
  return readText(text, lang).blocks.map((block) => block.text);
}

describe('lines and paragraphs', () => {
  it('takes one line as one paragraph in text copied from Word', () => {
    const text =
      'You can apply for a reduction if you are on a low income, and the council will look at your savings, your rent and who lives with you.\r\nBring proof of your income to the office.\r\n\r\nWe will write to you within 14 days.';
    assert.equal(texts(text).length, 3);
  });

  it('joins lines that a program wrapped at a fixed width', () => {
    const text = `Dear Mrs Khan,

You asked us to look again at your claim for help with your rent. We
have looked at it and we have not changed our decision, because your
savings are over the limit of £16,000. You can appeal to a tribunal
within one month of the date of this letter.

12 High Street
Oxford
OX1 1AA`;
    assert.deepEqual(texts(text), [
      'Dear Mrs Khan,',
      'You asked us to look again at your claim for help with your rent. We have looked at it and we have not changed our decision, because your savings are over the limit of £16,000. You can appeal to a tribunal within one month of the date of this letter.',
      '12 High Street',
      'Oxford',
      'OX1 1AA',
    ]);
  });

  it('is not misled by a long web address in wrapped text', () => {
    const text = `Read the guidance before you fill in the form, since it tells you
which papers to send. It is at
https://www.example.org/a/very/long/address/that/does/not/fit/in/a/single/line/of/this/text
and you can also ask for a printed copy at the desk of your library.`;
    assert.equal(texts(text).length, 1);
  });

  it('joins wrapped lines in scripts without capital letters', () => {
    const line = 'براہ کرم اپنی ملاقات کے لیے وقت پر آئیں اور اپنا پاسپورٹ ساتھ لائیں';
    assert.deepEqual(texts(`${line}\n${line}\nشکریہ`, 'ur'), [`${line} ${line} شکریہ`]);
  });

  it('keeps separate lines of similar length apart', () => {
    const text = 'Monday to Friday, 9am to 5pm, at the town hall\nSaturday, 10am to 1pm, at the Cowley library\nSunday and bank holidays, closed all the day';
    assert.equal(texts(text).length, 3);
  });

  it('joins Chinese lines without a space and keeps the hyphen of a compound', () => {
    const line = '请在预约时间前十分钟到达诊所并带上您的护照和最近的两封信件如果您不能来请提前打电话告诉我们谢谢';
    assert.deepEqual(texts(`${line}\n${line}`, 'zh'), [line + line]);
    const compound = 'You can claim this benefit if you are working, also if you are self-\nemployed, and your income is low.';
    assert.match(texts(compound)[0] ?? '', /self-employed/);
  });

  it('refuses text without content', () => {
    assert.throws(() => readText(' \n\t\n\u200b', 'en'), (error) => error instanceof ReadError && error.code === 'empty');
  });
});

describe('lists', () => {
  it('recognises bullets and takes them out', () => {
    assert.deepEqual(kinds('Bring:\n- your passport\n• two letters\n\u2013 a pen\no\tsecond level'), [
      ['paragraph', 'Bring:'],
      ['list-item', 'your passport'],
      ['list-item', 'two letters'],
      ['list-item', 'a pen'],
      ['list-item', 'second level'],
    ]);
  });

  it('does not take a sign before a figure for a bullet', () => {
    assert.deepEqual(texts('- 5 °C outside\n+ 44 20 7946 0000\n-5 °C\n*Subject to change'), [
      '- 5 °C outside',
      '+ 44 20 7946 0000',
      '-5 °C',
      '*Subject to change',
    ]);
  });

  it('takes a dash before a figure for a bullet when its neighbour is an item too', () => {
    assert.deepEqual(kinds('Bring:\n- 2 photos\n- your passport\n- 3 letters'), [
      ['paragraph', 'Bring:'],
      ['list-item', '2 photos'],
      ['list-item', 'your passport'],
      ['list-item', '3 letters'],
    ]);
    assert.deepEqual(texts('Night temperatures\n- 5 °C\n- 10 °C'), ['Night temperatures', '- 5 °C', '- 10 °C']);
  });

  it('recognises numbers, letters and Roman figures that follow each other', () => {
    const text = '1. Call us\n2. Wait\n   a) for a reply\n   b) for a letter\n\n(i) first\n(ii) second\n\n3. Come in';
    assert.deepEqual(kinds(text), [
      ['list-item', 'Call us'],
      ['list-item', 'Wait'],
      ['list-item', 'for a reply'],
      ['list-item', 'for a letter'],
      ['list-item', 'first'],
      ['list-item', 'second'],
      ['list-item', 'Come in'],
    ]);
  });

  it('recognises numbers in other scripts', () => {
    assert.deepEqual(kinds('۱. پاسپورٹ\n۲. خط', 'ur'), [['list-item', 'پاسپورٹ'], ['list-item', 'خط']]);
    assert.deepEqual(kinds('१. पासपोर्ट\n२. पत्र', 'hi'), [['list-item', 'पासपोर्ट'], ['list-item', 'पत्र']]);
  });

  it('recognises the marks that other languages put after a number', () => {
    const items: [LangCode, string][] = [
      ['es', '1.- Llame\n2.- Espere'],
      ['ar', '1- اتصل\n2- انتظر'],
      ['ar', '١ـ اتصل\n٢ـ انتظر'],
      ['hi', '१। फ़ोन करें\n२। रुकें'],
      ['ur', '۱۔ فون کریں\n۲۔ رکیں'],
      ['zh', '1、请打电话\n2、请等候'],
    ];
    for (const [lang, text] of items) {
      const expected = text.split('\n').map((line) => ['list-item', line.replace(/^\p{Nd}ـ?[^\p{L}]*/u, '')]);
      assert.deepEqual(kinds(text, lang), expected, text);
    }
    assert.deepEqual(texts('1 - 2 tablets\n2 - 3 tablets'), ['1 - 2 tablets', '2 - 3 tablets']);
    assert.deepEqual(texts('۱۔۵ لیٹر\n۲۔۵ لیٹر', 'ur'), ['۱۔۵ لیٹر', '۲۔۵ لیٹر']);
    assert.deepEqual(texts('1-  2 tablets\n2-  3 tablets'), ['1- 2 tablets', '2- 3 tablets']);
  });

  it('never takes a figure out of the text on weak evidence', () => {
    assert.deepEqual(texts('12. The tenant pays the rent.\n\n1.5 litres a day\n\n2026. A new year'), [
      '12. The tenant pays the rent.',
      '1.5 litres a day',
      '2026. A new year',
    ]);
    assert.deepEqual(texts('1. Mai: Feiertag\n2. Mai: geöffnet', 'de'), ['1. Mai: Feiertag', '2. Mai: geöffnet']);
  });

  it('joins the wrapped lines of an item', () => {
    const text = '- Send the form to us by post or bring it to the office before the\n  end of May.\n- Keep a copy.';
    assert.deepEqual(texts(text), ['Send the form to us by post or bring it to the office before the end of May.', 'Keep a copy.']);
  });
});

describe('Markdown', () => {
  it('recognises headings of both kinds and leaves out rules and fences', () => {
    assert.deepEqual(kinds('# Costs #\nText\n\nAppeals\n-------\nMore\n\n---\n\n```\ncode\n```\n#hashtag'), [
      ['heading', 'Costs'],
      ['paragraph', 'Text'],
      ['heading', 'Appeals'],
      ['paragraph', 'More'],
      ['paragraph', 'code'],
      ['paragraph', '#hashtag'],
    ]);
  });

  it('takes out emphasis and code marks, and nothing else', () => {
    assert.deepEqual(
      texts('You **must not** pay *more* than __£50__ or `£60`.\n\n5 * 3 * 2 is 30\n\nfile_name_one and *note\n\nName: ________ Date: ____\n\n2 \\* 3'),
      ['You must not pay more than £50 or £60.', '5 * 3 * 2 is 30', 'file_name_one and *note', 'Name: ________ Date: ____', '2 * 3'],
    );
  });

  it('shows link addresses as the Word reader does', () => {
    const { blocks, notes } = readText('[Apply online](https://www.gov.uk/apply) or see [www.gov.uk](https://www.gov.uk/) ![logo](a.png)<https://example.org/a>', 'en');
    assert.equal(blocks[0]?.text, 'Apply online (https://www.gov.uk/apply) or see www.gov.uk https://example.org/a');
    assert.deepEqual(notes, ['images-ignored']);
  });

  it('reads tables cell by cell, also those copied from Word', () => {
    const markdown = '| Day | Time |\n|-----|:----:|\n| Monday | 9am \\| 10am |';
    assert.deepEqual(kinds(markdown).map(([kind]) => kind), Array(4).fill('table-cell'));
    assert.equal(texts(markdown)[3], '9am | 10am');
    assert.deepEqual(kinds('Band\tRate\nA\t£1,204\nB\t£1,405\nEnd'), [
      ['table-cell', 'Band'], ['table-cell', 'Rate'],
      ['table-cell', 'A'], ['table-cell', '£1,204'],
      ['table-cell', 'B'], ['table-cell', '£1,405'],
      ['paragraph', 'End'],
    ]);
  });

  it('keeps a break that the writer asked for', () => {
    assert.deepEqual(texts('Town Hall  \nOxford'), ['Town Hall\nOxford']);
  });

  it('takes out quotation marks of e-mails', () => {
    assert.deepEqual(texts('> > Please reply.\n> Thank you.'), ['Please reply.', 'Thank you.']);
  });

  it("keeps the '>' of a limit that opens a line", () => {
    assert.deepEqual(texts('>18 years: 2 tablets\n\n<18 years: 1 tablet'), ['>18 years: 2 tablets', '<18 years: 1 tablet']);
    assert.deepEqual(texts('>£30: pay by card'), ['>£30: pay by card']);
    assert.deepEqual(texts('> >65 years: 1 tablet\n> 3 May suits me.'), ['>65 years: 1 tablet', '3 May suits me.']);
  });

  it('takes out the marks of an e-mail that sets no space after them', () => {
    assert.deepEqual(texts('>Thank you.\n>3 May suits me.\n>>5 May too.'), ['Thank you.', '3 May suits me.', '5 May too.']);
  });
});

describe('speed', () => {
  it('reads long and awkward text in reasonable time', () => {
    const started = performance.now();
    readText('One line of a long list without any blank line\n'.repeat(50_000), 'en');
    readText(`${'*'.repeat(20_000)} ${'_a '.repeat(5_000)} ${'['.repeat(20_000)} ${'a|'.repeat(20_000)}`, 'en');
    readText(`${' '.repeat(50_000)}x\n${'-'.repeat(50_000)}x`, 'en');
    assert.ok(performance.now() - started < 10_000);
  });
});
