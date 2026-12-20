import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { segment } from '../../src/engine/index.ts';
import { splitSentences } from '../../src/engine/segment.ts';
import { document } from './help.ts';

describe('sentences', () => {
  const cases: [lang: string, sentences: string[]][] = [
    ['en', ['Ask for Dr. Singh at the desk.', 'She is in today.']],
    ['en', ['Bring proof, e.g. a bill or a bank statement.', 'Copies are fine.']],
    ['en', ['Your fee is £12.50 per visit.', 'Pay at the desk.']],
    ['en', ['Come at 5.30 p.m. on Monday.', 'Bring this letter.']],
    ['en', ['We close at 5 p.m.', 'Please come early.']],
    ['en', ['Write to J. K. Rowe at No. 5.', 'Reply soon.']],
    ['en', ['You may need a test for hepatitis B.', 'You can ask for it here.']],
    ['en', ['Do you need help?', 'Call us!', 'We are open.']],
    ['en', ['The U.S. Senate met.', 'It voted.']],
    ['en', ['She said, "Come in."', 'We did.']],
    ['es', ['Traiga un documento, p. ej. el pasaporte.', 'Venga pronto.']],
    ['es', ['Pregunte por la Dra. Ruiz.', '¿Necesita ayuda?', '¡Llame!']],
    ['fr', ['Demandez M. Dupont au 2e étage.', 'Il est là.']],
    ['pl', ['Adres to ul. Długa 5.', 'Prosimy dzwonić.']],
    ['pl', ['Wizyta 6 kwietnia 2026 r. o godz. 17.30.', 'Prosimy przyjść wcześniej.']],
    ['ar', ['هل تحتاج إلى مساعدة؟', 'اتصل بنا.', 'نحن هنا.']],
    ['ur', ['آپ کی ملاقات پیر کو ہے۔', 'کیا آپ آ سکتے ہیں؟', 'ہمیں بتائیں۔']],
    ['hi', ['आपकी मुलाकात सोमवार को है।', 'क्या आप आ सकते हैं?', 'हमें बताएं।']],
    ['hi', ['पानी पीजिए |', 'दवा लीजिए |']],
    ['bn', ['আপনার সাক্ষাৎ সোমবার।', 'আমাদের জানান।']],
  ];
  for (const [lang, sentences] of cases) {
    it(`${lang}: ${sentences.join(' / ')}`, () => {
      assert.deepEqual(splitSentences(sentences.join(' '), lang), sentences);
    });
  }

  it('keeps a decimal, a time and a version number whole', () => {
    assert.equal(splitSentences('Take 2.5 ml at 17.30 as in section 3.5.2 of the leaflet.', 'en').length, 1);
  });

  it('copes with a malformed language code', () => {
    assert.deepEqual(splitSentences('One. Two.', 'x_y z'), ['One.', 'Two.']);
  });
});

describe('blocks', () => {
  it('keeps headings, table cells and short list items whole', () => {
    const { blocks } = document('en', '# Before you come. Read this.\n* Eat. Drink.\n| 5. May\nOne. Two.');
    const segments = segment({ lang: 'en', blocks });
    assert.deepEqual(
      segments.map(({ id, block, kind, text }) => [id, block, kind, text]),
      [
        [0, 0, 'heading', 'Before you come. Read this.'],
        [1, 1, 'list-item', 'Eat. Drink.'],
        [2, 2, 'table-cell', '5. May'],
        [3, 3, 'paragraph', 'One.'],
        [4, 3, 'paragraph', 'Two.'],
      ],
    );
  });

  it('cuts a long list item into sentences', () => {
    const text = `${'Bring every letter that we sent you about this. '.repeat(5)}Come early.`;
    assert.equal(segment({ lang: 'en', blocks: [{ kind: 'list-item', text }] }).length, 6);
  });

  it('leaves no segment for an empty block', () => {
    const blocks = ['', '  \n ', 'Here.'].map((text) => ({ kind: 'paragraph' as const, text }));
    assert.deepEqual(segment({ lang: 'en', blocks }).map(({ id, block }) => [id, block]), [[0, 2]]);
    assert.deepEqual(segment({ lang: 'en', blocks: [] }), []);
  });

  it('cuts text without full stops and loses nothing', () => {
    const texts = ['12, 34; '.repeat(1000), 'word '.repeat(2000), 'x'.repeat(5000), '😀'.repeat(2000)];
    for (const text of texts) {
      const segments = segment({ lang: 'en', blocks: [{ kind: 'paragraph', text }] });
      assert.ok(segments.length > 1);
      for (const piece of segments) {
        assert.ok(piece.text.length <= 1500);
        assert.doesNotMatch(piece.text, /\p{Cs}/u, 'a character was cut in two');
      }
      assert.equal(segments.map((piece) => piece.text).join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
    }
  });
});
