import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compare } from '../../src/engine/index.ts';
import { brief, document, rewrite } from './help.ts';
import { APPOINTMENT, COUNCIL } from './letters.ts';

type Language = 'es' | 'pl' | 'ar' | 'ur';

/** Changes one thing in a letter and returns what the comparison says. */
function changed(lang: Language, from: string, to: string): string[] {
  const text = APPOINTMENT[lang];
  assert.equal(text.split(from).length, 2, `'${from}' should appear once`);
  return brief(compare(document('en', APPOINTMENT.en), document(lang, text.replace(from, to)), { mode: 'translation' }).findings);
}

describe('a hospital letter and its translations', () => {
  it('raises nothing strong when the translation is right', () => {
    for (const lang of ['es', 'pl', 'ar', 'ur'] as const) {
      const { findings } = compare(document('en', APPOINTMENT.en), document(lang, APPOINTMENT[lang]), { mode: 'translation' });
      // Urdu says 'if you do not come' for 'if you miss'.
      assert.deepEqual(brief(findings), lang === 'ur' ? ['weak negation added نہیں'] : [], lang);
    }
  });

  const planted: [Language, from: string, to: string, finding: string][] = [
    ['es', '14 de abril', '24 de abril', 'strong date changed 14 April 2026 > 24 de abril de 2026'],
    ['es', '12,50', '125,0', 'strong number changed £12.50 > 125,0 £'],
    ['es', 'No debe comer', 'Debe comer', 'strong negation missing not'],
    ['es', 'scans@', 'scan@', 'strong link changed scans@example.org > scan@example.org'],
    ['pl', 'kwietnia', 'maja', 'strong date changed 14 April 2026 > 14 maja 2026'],
    ['pl', 'godz. 9.30', 'godz. 8.30', 'strong time changed 9.30am > 8.30'],
    ['pl', 'Nie wolno jeść', 'Wolno jeść', 'strong negation missing not'],
    ['pl', '48 godzin', '84 godzin', 'strong number changed 48 > 84'],
    ['ar', '٦ ساعات', '٩ ساعات', 'strong number changed 6 > ٩'],
    ['ar', 'أبريل', 'أغسطس', 'strong date changed 14 April 2026 > ١٤ أغسطس ٢٠٢٦'],
    // 'Stop' may itself stand for a 'do not', so this one is only weak.
    ['ar', 'لا تتوقف', 'توقف', 'weak negation missing not'],
    ['ar', '020 7946 0321', '020 7946 0312', 'strong number changed 020 7946 0321 > 020 7946 0312'],
    ['ur', '۲۸ دن', '۸۲ دن', 'strong number changed 28 > ۸۲'],
    ['ur', 'صبح ۹:۳۰', 'صبح ۹:۰۳', 'strong time changed 9.30am > ۹:۰۳'],
    ['ur', 'کچھ نہیں کھانا', 'کھانا', 'strong negation missing not'],
  ];
  for (const [lang, from, to, finding] of planted) {
    it(`${lang}: ${from} > ${to}`, () => assert.ok(changed(lang, from, to).includes(finding), changed(lang, from, to).join('\n')));
  }
});

describe('a council letter in plain English', () => {
  it('raises nothing strong when the rewrite is right', () => {
    const { findings } = rewrite(COUNCIL.formal, COUNCIL.plain);
    assert.deepEqual(brief(findings), [
      'weak passage added Please send us these papers.',
      // One 'not' became a sentence of its own, the passage below.
      'weak negation changed not, not > not (count-differs)',
      'weak passage added We cannot send papers back.',
    ]);
  });

  const planted: [from: string, to: string, finding: string][] = [
    ['27 March', '17 March', 'strong date changed 27 March 2026 > 17 March 2026'],
    ['by 5pm', 'by 6pm', 'strong time changed 5pm > 6pm'],
    ['the last three months', 'the last two months', 'strong number changed 3 > two'],
    ['£112.40', '£121.40', 'strong number changed £112.40 > £121.40'],
    ['You must keep paying', 'You can keep paying', 'strong obligation changed are required > can'],
    ['you should tell us', 'you can tell us', 'strong obligation changed should > can'],
    ['Send copies only, not the originals.', 'Send the originals.', 'strong negation missing not, not'],
    ['0161 496 0145', '0161 496 0154', 'strong number changed 0161 496 0145 > 0161 496 0154'],
  ];
  for (const [from, to, finding] of planted) {
    it(`${from} > ${to}`, () => {
      assert.equal(COUNCIL.plain.split(from).length, 2);
      const found = brief(rewrite(COUNCIL.formal, COUNCIL.plain.replace(from, to)).findings);
      assert.ok(found.includes(finding), found.join('\n'));
    });
  }

  it('finds the paragraph about instalments when it is left out', () => {
    const found = brief(rewrite(COUNCIL.formal, COUNCIL.plain.replace(/You must keep paying.*\n/, '')).findings);
    assert.ok(found.some((finding) => finding.startsWith('strong passage missing You are required to continue paying')), found.join('\n'));
  });
});
