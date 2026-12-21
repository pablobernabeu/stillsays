import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import { pageDisplay, ranInAny, shownCount, type LeafletResult } from '../../bench/leaflet-run.ts';
import { decodeEntities, htmlToMarkdown } from '../../bench/leaflet-text.ts';
import {
  cachedText, cachePath, divide, divisionChecksum, englishLeaflets, inScriptOf, laterChanges, LEAFLET_PARTS, leafletDocument, leafletFile,
  LEAFLETS_FILE, looksTranslated, SEEN, sha256, translatedLeaflets, type GovukItem, type LeafletPage, type LeafletPair,
} from '../../bench/leaflets.ts';
import { BENCH_LANGUAGES } from '../../bench/languages.ts';
import { APART } from '../../bench/letter-run.ts';
import { ranChecks, type Reading } from '../../bench/measure.ts';
import { compare } from '../../src/engine/index.ts';
import type { CheckRun, Comparison } from '../../src/engine/types.ts';
import { readText } from '../../src/readers/index.ts';
import { root } from '../../scripts/models.ts';
import { fixtureEvidence } from '../app/help.ts';

describe('the text of a GOV.UK page', () => {
  it('keeps headings, paragraphs, list items and table rows, and leaves out what a paste would not keep', () => {
    const html = [
      '<h2 id="results">Your results</h2>',
      '<p>Most people (<a href="https://www.nhs.uk/screening">read more</a>) get a <strong>normal</strong> result.</p>',
      '<nav><p>Contents</p></nav>',
      '<ul><li><p>Call 0800&nbsp;707 6060</p></li><li>Free &amp; private</li></ul>',
      '<table><tr><th>Age</th><th>When</th></tr><tr><td>50 | 74</td><td>every 2 years</td></tr></table>',
      "<script>const x = '<p>hidden</p>';</script>",
      '<p>Line<br>break</p><!-- a note -->',
    ].join('\n');
    assert.equal(
      htmlToMarkdown(html),
      [
        '## Your results', '', 'Most people (read more) get a normal result.', '', '- Call 0800 707 6060', '- Free & private', '',
        '| Age | When |', '| --- | --- |', '| 50 / 74 | every 2 years |', '', 'Line break', '',
      ].join('\n'),
    );
  });

  it('reads named and numbered entities and leaves unknown ones alone', () => {
    assert.equal(decodeEntities('&#x41;&#66;&pound;5 &unknown; &#x110000;'), 'AB£5 &unknown; &#x110000;');
  });

  it('gives text that the reader of the page reads as headings, paragraphs and list items', () => {
    const { blocks } = readText(htmlToMarkdown('<h3>Before</h3><p>Do not eat.</p><ul><li>Drink water.</li></ul>'), 'en');
    assert.deepEqual(blocks.map(({ kind, text }) => [kind, text]), [['heading', 'Before'], ['paragraph', 'Do not eat.'], ['list-item', 'Drink water.']]);
  });
});

describe('the rule that makes a pair', () => {
  const attachment = (title: string, locale: string | null, url: string, type = 'html') => ({ attachment_type: type, locale, title, url });

  it('takes the English leaflet and leaves out its other formats and mislabelled translations', () => {
    const publication: GovukItem = {
      title: 'Bowel cancer screening',
      details: {
        attachments: [
          attachment('NHS bowel cancer screening', 'en', '/a'),
          attachment('Audio transcript: bowel cancer screening', 'en', '/b'),
          attachment('Bowel cancer screening (Polish)', null, '/c'),
          attachment('Bowel cancer screening (PDF)', 'en', '/d', 'file'),
          attachment('Badania przesiewowe', 'pl', '/e'),
        ],
      },
    };
    assert.deepEqual(englishLeaflets(publication).map(({ url }) => url), ['/a']);
    assert.ok(looksTranslated('فحص سرطان الأمعاء') && looksTranslated('Leaflet (Simplified Chinese)') && !looksTranslated('Leaflet for parents'));
  });

  it('gathers each translation once, from the publication and from its editions in other languages', () => {
    const publication: GovukItem = { title: 'Leaflet', details: { attachments: [attachment('Ulotka', 'pl', '/pl')] } };
    const editions = [
      { locale: 'ar', item: { title: 'نشرة', details: { attachments: [attachment('نشرة', 'ar', '/ar'), attachment('Folleto', 'es', '/es')] } } },
      { locale: 'pl', item: { title: 'Ulotka', details: { attachments: [attachment('Ulotka', 'pl', '/pl')] } } },
    ];
    assert.deepEqual(translatedLeaflets(publication, editions).map(({ url }) => url), ['/pl', '/ar']);
  });

  it('counts only changes to the wording made after the translation appeared', () => {
    const history = [
      { public_timestamp: '2025-12-01T09:00:00Z', note: 'First published.' },
      { public_timestamp: '2026-01-01T09:00:00Z', note: 'Added Polish translation.' },
      { public_timestamp: '2026-02-01T09:00:00Z', note: 'Updated  the section on results.' },
    ];
    assert.deepEqual(laterChanges(history, '2025-12-15T10:00:00+00:00'), ['2026-02-01: Updated the section on results.']);
    assert.deepEqual(laterChanges(history, undefined), []);
  });

  it('keeps a translation written in the script of its language', () => {
    assert.ok(inScriptOf('es', 'Su cita es el lunes.'));
    assert.ok(inScriptOf('ar', 'موعدك يوم الاثنين في عيادة NHS FIT www.nhs.uk/bowel'));
    assert.ok(!inScriptOf('ar', 'Your appointment is on Monday.'));
    assert.ok(!inScriptOf('pa', 'آپ دی ملاقات سوموار نوں ہے'), 'Punjabi in Shahmukhi is not the Gurmukhi that StillSays reads');
    // A short Chinese page with many Latin letters in abbreviations and addresses.
    assert.ok(inScriptOf('zh', '这是筛查的说明。NHS FIT kit, www.nhs.uk/conditions/bowel-cancer-screening'));
    assert.ok(!inScriptOf('zh', '這是篩查的說明，請聯絡醫療服務。'));
    assert.ok(!inScriptOf('hi', ''));
  });

  it('counts only letters of the script, so its digits do not make up for letters of another', () => {
    // Two Arabic letters beside six Cyrillic ones, with nine Arabic-Indic digits.
    assert.ok(!inScriptOf('ar', 'من привет ١٢٣٤٥٦٧٨٩'));
    // The vowel signs of Devanagari are marks, not letters, and are left out on both sides of the share.
    assert.ok(inScriptOf('hi', 'हिन्दी में जानकारी NHS'));
  });
});

describe('the division into parts', () => {
  const pairs = [
    ...['a', 'b', 'c', 'd', 'e'].map((id) => ({ id: `nhs:${id}:es`, lang: 'es' })),
    ...['a', 'b', 'c'].map((id) => ({ id: `nhs:${id}:ar`, lang: 'ar' })),
    { id: 'nhs:a:vi', lang: 'vi' },
  ];
  const seen = ['nhs:a:es', 'nhs:a:ar'];

  it('sets the seen pairs apart and halves the rest of each language, the larger half untouched', () => {
    const parts = divide(pairs, seen);
    assert.equal(parts.size, pairs.length);
    for (const id of seen) assert.equal(parts.get(id), 'seen');
    const count = (lang: string, part: string): number => pairs.filter((pair) => pair.lang === lang && parts.get(pair.id) === part).length;
    assert.deepEqual([count('es', 'untouched'), count('es', 'planting')], [2, 2]);
    assert.deepEqual([count('ar', 'untouched'), count('ar', 'planting')], [1, 1]);
    assert.deepEqual([count('vi', 'untouched'), count('vi', 'planting')], [1, 0]);
  });

  it('is the same every time and in any order of the pairs, and one language does not move another', () => {
    const parts = divide(pairs, seen);
    assert.deepEqual([...divide([...pairs].reverse(), seen)].sort(), [...parts].sort());
    const more = divide([...pairs, { id: 'nhs:z:ar', lang: 'ar' }], seen);
    for (const { id, lang } of pairs) if (lang !== 'ar') assert.equal(more.get(id), parts.get(id), id);
  });

  it('falls otherwise with another seed', () => {
    const many = Array.from({ length: 40 }, (_, index) => ({ id: `nhs:${String(index).padStart(2, '0')}:uk`, lang: 'uk' }));
    const [one, other] = [divide(many, [], '20261220'), divide(many, [], '20261221')];
    assert.ok(many.some(({ id }) => one.get(id) !== other.get(id)));
  });
});

describe('the frozen file of pairs', { skip: !existsSync(LEAFLETS_FILE) }, () => {
  it('holds a division that its seed and rule give again, with the counts and the checksum it records', () => {
    const { pairs, division } = leafletFile();
    assert.deepEqual(division.seenAsked, [...SEEN]);
    const parts = divide(pairs, division.seenAsked, division.seed);
    for (const pair of pairs) assert.equal(pair.part, parts.get(pair.id), pair.id);
    for (const part of LEAFLET_PARTS) assert.equal(division.counts[part], pairs.filter((pair) => pair.part === part).length, part);
    for (const [lang, counts] of Object.entries(division.byLanguage)) {
      for (const part of LEAFLET_PARTS) assert.equal(counts[part], pairs.filter((pair) => pair.lang === lang && pair.part === part).length, `${lang} ${part}`);
    }
    assert.equal(division.checksum, divisionChecksum(pairs));
  });

  it('describes each pair without its text, in languages that StillSays compares', () => {
    const { pairs } = leafletFile();
    const languages = new Set(BENCH_LANGUAGES.map(({ lang }) => lang));
    assert.equal(new Set(pairs.map(({ id }) => id)).size, pairs.length, 'every id once');
    for (const pair of pairs) {
      assert.ok(languages.has(pair.lang), pair.id);
      for (const page of [pair.english, pair.translation]) {
        assert.match(page.url, /^https:\/\/www\.gov\.uk\//);
        assert.match(page.bodySha256, /^[0-9a-f]{64}$/);
        assert.match(page.textSha256, /^[0-9a-f]{64}$/);
      }
      const keys = Object.keys(pair).sort();
      assert.deepEqual(keys, ['english', 'id', 'lang', 'part', 'publication', 'source', 'title', 'translation']);
    }
  });
});

describe('the cache of pages', () => {
  const folder = mkdtempSync(join(tmpdir(), 'leaflets-'));
  after(() => rmSync(folder, { recursive: true, force: true }));
  const body = '<h2>Before your test</h2><p>Do not eat for 4 hours.</p>';
  const url = 'https://www.gov.uk/government/publications/a-leaflet/before-your-test';
  const page: LeafletPage = { url, bodySha256: sha256(body), textSha256: sha256(htmlToMarkdown(body)) };
  const keep = (text: string): void => {
    mkdirSync(dirname(cachePath(url, folder)), { recursive: true });
    writeFileSync(cachePath(url, folder), text);
  };

  it('gives the text of a kept page that matches its checksums', () => {
    keep(body);
    assert.equal(cachedText(page, folder), '## Before your test\n\nDo not eat for 4 hours.\n');
  });

  it('refuses a page that is missing, that has changed, or whose text would come out otherwise', () => {
    assert.throws(() => cachedText({ ...page, url: `${url}-other` }, folder), /not in the cache/);
    keep(body.replace('4 hours', '6 hours'));
    assert.throws(() => cachedText(page, folder), /does not match its checksum/);
    keep(body);
    assert.throws(() => cachedText({ ...page, textSha256: sha256('something else') }, folder), /text made from the page/);
  });

  it('gives long addresses short names of their own', () => {
    const long = `${url}/${'a'.repeat(200)}`;
    assert.ok(cachePath(long, folder).length < folder.length + 160);
    assert.notEqual(cachePath(long, folder), cachePath(`${long}b`, folder));
  });
});

describe('a pair as the page reads it', () => {
  const pair = { id: 'nhs:test:es', lang: 'es', source: 'nhs-screening-leaflets' } as LeafletPair;
  const english = '## Your test\n\nDo not eat. Drink water.\n\n- Bring this letter.\n';

  it('numbers both sides alike when the reader cuts them alike', () => {
    const document = leafletDocument(pair, english, '## Su prueba\n\nNo coma. Beba agua.\n\n- Traiga esta carta.\n');
    assert.ok(document.shared);
    const ids = (side: typeof document.original): number[] => side.flatMap(({ units }) => units.map(({ id }) => id));
    assert.deepEqual(ids(document.other), ids(document.original));
  });

  it('numbers the sides apart when a sentence was split or joined', () => {
    const document = leafletDocument(pair, english, '## Su prueba\n\nNo coma y beba agua.\n\n- Traiga esta carta.\n');
    assert.ok(!document.shared);
    assert.ok(document.other.every(({ units }) => units.every(({ id }) => id >= APART)));
  });
});

describe('what the page would show', () => {
  const comparison = compare(
    readText('You do not need to fast before the test.\n\nYour test is on 14 May 2026 at 10:30.', 'en'),
    readText('Necesita ayunar antes de la prueba.\n\nSu prueba es el 15 de mayo de 2026 a las 10:30.', 'es'),
    { mode: 'translation' },
  );

  it('counts each finding once, under its check, as a main finding, a hint or left out', () => {
    assert.deepEqual(comparison.findings.map(({ check, strength }) => [check, strength]), [['negation', 'strong'], ['date', 'strong']]);
    const counts = shownCount(comparison, (finding) => (finding.check === 'negation' ? 'off' : 'main'));
    assert.deepEqual(counts.negation, { main: 0, hint: 0, off: 1 });
    assert.deepEqual(counts.date, { main: 1, hint: 0, off: 0 });
    assert.deepEqual(counts.number, { main: 0, hint: 0, off: 0 });
    assert.deepEqual(shownCount(comparison, () => 'hint').date, { main: 0, hint: 1, off: 0 });
  });

  it('lists the checks that ran on any document, in the order of the engine', () => {
    const reading = (checks: Comparison['checks']): Pick<Reading, 'comparison'> => ({ comparison: { ...comparison, checks } });
    // Two paragraphs on each side are too few for the passage check by rules alone.
    assert.ok(!ranChecks(comparison.checks).includes('passage'));
    const longer = comparison.checks.map((run): CheckRun => (run.check === 'passage' ? { check: 'passage', ran: true, basis: 'rules' } : run));
    assert.deepEqual(ranInAny([reading(comparison.checks), reading(longer)]), ['number', 'date', 'time', 'link', 'negation', 'passage']);
    assert.deepEqual(ranInAny([]), []);
  });

  it('follows the published file, and treats a language it lacks as untested', () => {
    const evidence = fixtureEvidence();
    const [negation, date] = comparison.findings;
    const status = evidence.languages.find(({ lang }) => lang === 'es');
    assert.equal(pageDisplay('es', evidence)(date!), status?.display.date?.rules ?? 'untested');
    assert.equal(pageDisplay('xx', evidence)(negation!), 'untested');
  });
});

describe('the results of the leaflets', { skip: !existsSync(resolve(root, 'bench/data/results-leaflets.json')) }, () => {
  const { results, engine, leaflets } = JSON.parse(readFileSync(resolve(root, 'bench/data/results-leaflets.json'), 'utf8')) as {
    results: LeafletResult[];
    engine: string;
    leaflets: { checksum: string };
  };

  it('belong to the frozen division and to one version of the rules', () => {
    assert.equal(leaflets.checksum, leafletFile().division.checksum);
    assert.ok(results.length > 0 && results.every((result) => result.engine === engine));
  });

  it('show each finding on correct text once, and catch no more errors than were planted', () => {
    for (const result of results) {
      const name = `${result.lang} ${result.layer} ${result.part}`;
      if (result.part === 'untouched') {
        for (const [check, counts] of Object.entries(result.intact!.checks)) {
          const shown = result.shown?.[check as keyof typeof result.shown];
          assert.equal((shown?.main ?? 0) + (shown?.hint ?? 0) + (shown?.off ?? 0), counts.flags, `${name} ${check}`);
          assert.ok(counts.strongFlags <= counts.flags, name);
        }
      } else {
        for (const count of result.errors ?? []) assert.ok(count.strong <= count.caught && count.caught <= count.planted && count.planted > 0, `${name} ${count.error}`);
      }
    }
  });
});
