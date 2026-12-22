import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Block } from '../../src/engine/types.ts';
import { readDocx } from '../../src/readers/docx.ts';
import { paragraph, run, wordFile, wordParts, xml, zip, type WordParts } from './word-file.ts';

async function read(parts: WordParts | string) {
  return readDocx(wordFile(parts), 'en');
}

async function texts(parts: WordParts | string): Promise<string[]> {
  return (await read(parts)).blocks.map((block) => block.text);
}

async function kinds(parts: WordParts | string): Promise<[Block['kind'], string][]> {
  return (await read(parts)).blocks.map((block) => [block.kind, block.text]);
}

const TEXT_BOX = (text: string) => `<w:txbxContent>${paragraph(text)}</w:txbxContent>`;

describe('paragraphs and runs', () => {
  it('joins runs, keeps marked spaces and drops blank paragraphs', async () => {
    const body = `<w:p>${run('Bring ')}${run('two')}${run(' letters.')}</w:p><w:p/><w:p><w:r><w:t>  </w:t></w:r></w:p>`;
    assert.deepEqual(await read(body), { lang: 'en', blocks: [{ kind: 'paragraph', text: 'Bring two letters.' }] });
  });

  it('keeps spaces that the file does not mark as meant, as in files converted from PDF', async () => {
    const body = '<w:p><w:r><w:t>Do not </w:t></w:r><w:r><w:t>eat</w:t></w:r><w:r><w:t> </w:t></w:r><w:r><w:t>today</w:t></w:r></w:p>';
    assert.deepEqual(await texts(body), ['Do not eat today']);
  });

  it('does not take the indentation of the XML for text', async () => {
    assert.deepEqual(await texts('<w:p>\n <w:r>\n  <w:t>\n   under\n  </w:t>\n </w:r><w:r><w:t>ground</w:t></w:r></w:p>'), ['underground']);
  });

  it('reads tabs, breaks and hyphens', async () => {
    const body = `<w:p>${run('Date:')}<w:r><w:tab/><w:t>12 May</w:t><w:br/><w:t>drop</w:t><w:noBreakHyphen/><w:t>in, co</w:t><w:softHyphen/><w:t>operate, re\u00adturn</w:t></w:r></w:p>`;
    assert.deepEqual(await texts(body), ['Date:\t12 May\ndrop-in, cooperate, return']);
  });

  it('maps symbols and drops ornaments without a meaning', async () => {
    const symbol = (font: string, code: string) => `<w:r><w:sym w:font="${font}" w:char="${code}"/></w:r>`;
    const body = `<w:p>${symbol('Symbol', 'F0B3')}${run('5 ')}${symbol('Symbol', 'F06D')}${run('g ')}${symbol('Wingdings', 'F0FC')}${symbol('Wingdings', 'F0C1')}${symbol('Arial', '2022')}</w:p>`;
    assert.deepEqual(await texts(body), ['≥5 μg ✓•']);
  });

  it('reads a symbol in a font named after a property of every object as its own character', async () => {
    const symbol = (font: string, code: string) => `<w:r><w:sym w:font="${font}" w:char="${code}"/></w:r>`;
    const body = `<w:p>${symbol('Constructor', '0041')}${symbol('toString', '0042')}${symbol('__proto__', '0043')}</w:p>`;
    assert.deepEqual(await texts(body), ['ABC']);
  });

  it('reads tick boxes typed as letters in a symbol font', async () => {
    const boxes = `<w:p>${run('Yes ')}${run('o', '<w:rFonts w:ascii="Wingdings" w:hAnsi="Wingdings"/>')}${run(' No ')}${run('o', '<w:rFonts w:ascii="Arial"/>')}</w:p>`;
    assert.deepEqual(await texts(boxes), ['Yes □ No o']);
  });

  it('leaves out hidden text', async () => {
    const body = `<w:p>${run('Shown')}${run(' hidden', '<w:vanish/>')}${run(' again', '<w:vanish w:val="0"/>')}</w:p>`;
    assert.deepEqual(await texts(body), ['Shown again']);
  });

  it('keeps raised figures apart from the number before them', async () => {
    const raised = '<w:vertAlign w:val="superscript"/>';
    const body = `<w:p>${run('10')}${run('6', raised)}${run(' cells, 10')}${run('-3', raised)}${run(' g, 1')}${run('st', raised)}${run(' day')}</w:p>`;
    assert.deepEqual(await texts(body), ['10⁶ cells, 10⁻³ g, 1st day']);
  });

  it('writes fractions and powers in equations on one line', async () => {
    const part = (name: string, value: string) => `<m:${name}><m:r><m:t>${value}</m:t></m:r></m:${name}>`;
    const body = `<w:p>${run('Take ')}<m:oMath><m:f><m:fPr/>${part('num', '1')}${part('den', '2')}</m:f></m:oMath>${run(' of ')}<m:oMath><m:sSup>${part('e', '10')}${part('sup', '6')}</m:sSup></m:oMath></w:p>`;
    assert.deepEqual(await texts(body), ['Take 1/2 of 10^6']);
  });

  it('keeps Arabic and Devanagari text and joiners', async () => {
    const urdu = 'براہِ کرم ۱۲ مئی کو آئیں';
    const persian = 'می\u200cخواهم';
    assert.deepEqual(await texts(paragraph(urdu) + paragraph(persian) + paragraph('कृपया १२ मई को आएँ')), [
      urdu,
      persian,
      'कृपया १२ मई को आएँ',
    ]);
  });

  it('reads content controls, smart tags and direction marks', async () => {
    const body = `<w:sdt><w:sdtPr><w:alias w:val="not text"/></w:sdtPr><w:sdtContent>${paragraph(
      `<w:sdt><w:sdtContent>${run('One ')}</w:sdtContent></w:sdt><w:smartTag>${run('two ')}</w:smartTag><w:bdo w:val="rtl">${run('three')}</w:bdo>`,
    )}</w:sdtContent></w:sdt>`;
    assert.deepEqual(await texts(body), ['One two three']);
  });
});

describe('headings and lists', () => {
  const styles = [
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normalny"><w:name w:val="Normal"/></w:style>',
    '<w:style w:type="paragraph" w:styleId="Nagwek1"><w:name w:val="heading 1"/><w:basedOn w:val="Normalny"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>',
    '<w:style w:type="paragraph" w:styleId="Tytu"><w:name w:val="Title"/></w:style>',
    '<w:style w:type="paragraph" w:styleId="Naszdzia"><w:name w:val="Nasz dział"/><w:basedOn w:val="Nagwek1"/></w:style>',
    '<w:style w:type="paragraph" w:styleId="Listapunktowana"><w:name w:val="List Bullet"/><w:pPr><w:numPr><w:numId w:val="3"/></w:numPr></w:pPr></w:style>',
    '<w:style w:type="paragraph" w:styleId="Ptla"><w:name w:val="Loop"/><w:basedOn w:val="Ptla"/></w:style>',
  ].join('');
  const styled = (id: string, more = '') => `<w:pStyle w:val="${id}"/>${more}`;

  it('recognises translated heading styles and styles based on them', async () => {
    const body =
      paragraph('Tytuł', styled('Tytu')) +
      paragraph('Rozdział', styled('Nagwek1')) +
      paragraph('Dział', styled('Naszdzia')) +
      paragraph('Nie nagłówek', styled('Nagwek1', '<w:outlineLvl w:val="9"/>')) +
      paragraph('Zwykły', '<w:outlineLvl w:val="2"/>') +
      paragraph('Pętla', styled('Ptla')) +
      paragraph('Tekst');
    assert.deepEqual(await kinds({ body, styles }), [
      ['heading', 'Tytuł'],
      ['heading', 'Rozdział'],
      ['heading', 'Dział'],
      ['paragraph', 'Nie nagłówek'],
      ['heading', 'Zwykły'],
      ['paragraph', 'Pętla'],
      ['paragraph', 'Tekst'],
    ]);
  });

  it('falls back on the style identifier when there is no list of styles', async () => {
    assert.deepEqual(await kinds(paragraph('About you', styled('Heading2'))), [['heading', 'About you']]);
  });

  it('recognises lists set directly or by style, and paragraphs taken out of one', async () => {
    const numbered = (id: number) => `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${id}"/></w:numPr>`;
    const body =
      paragraph('direct', numbered(1)) +
      paragraph('by style', styled('Listapunktowana')) +
      paragraph('taken out', styled('Listapunktowana', numbered(0))) +
      paragraph('numbered heading', styled('Nagwek1', numbered(1)));
    assert.deepEqual(await kinds({ body, styles }), [
      ['list-item', 'direct'],
      ['list-item', 'by style'],
      ['paragraph', 'taken out'],
      ['heading', 'numbered heading'],
    ]);
  });
});

describe('tables, text boxes and notes', () => {
  it('reads a table cell by cell, with tables inside cells', async () => {
    const cell = (content: string) => `<w:tc><w:tcPr/>${content}</w:tc>`;
    const inner = `<w:tbl><w:tr>${cell(paragraph('inner'))}</w:tr></w:tbl>`;
    const body = `<w:tbl><w:tblPr/><w:tblGrid/><w:tr>${cell(paragraph('Day'))}${cell(paragraph('Time') + paragraph('from 9am'))}</w:tr><w:tr>${cell(inner + '<w:p/>')}${cell(paragraph('last'))}</w:tr></w:tbl>${paragraph('after')}`;
    assert.deepEqual(await kinds(body), [
      ['table-cell', 'Day'],
      ['table-cell', 'Time'],
      ['table-cell', 'from 9am'],
      ['table-cell', 'inner'],
      ['table-cell', 'last'],
      ['paragraph', 'after'],
    ]);
  });

  it('reads a text box once, after the paragraph that holds it', async () => {
    const twice = `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wps:wsp><wps:txbx>${TEXT_BOX('In a box')}</wps:txbx></wps:wsp></w:drawing></mc:Choice><mc:Fallback><w:pict><v:shape><v:textbox>${TEXT_BOX('In a box')}</v:textbox></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r>`;
    const result = await read(paragraph(`${run('Before ')}${twice}${run('and after')}`) + paragraph('Next'));
    assert.deepEqual(result.blocks.map((block) => block.text), ['Before and after', 'In a box', 'Next']);
    assert.deepEqual(result.notes, ['text-boxes-included']);
  });

  it('reads text boxes of older files and the fallback when it stands alone', async () => {
    const old = `<w:r><w:pict><v:shape><v:textbox>${TEXT_BOX('Old box')}</v:textbox></v:shape></w:pict></w:r>`;
    const alone = `<w:r><mc:AlternateContent><mc:Fallback><w:t>only here</w:t></mc:Fallback></mc:AlternateContent></w:r>`;
    assert.deepEqual(await texts(paragraph(old) + paragraph(alone)), ['Old box', 'only here']);
  });

  it('says that pictures were not read', async () => {
    const picture = '<w:r><w:drawing><pic:pic/></w:drawing></w:r>';
    assert.deepEqual((await read(paragraph(run('Logo') + picture))).notes, ['images-ignored']);
  });

  it('puts notes at the end in the order of their references', async () => {
    const reference = (type: string, id: number) => `<w:r><w:${type}Reference w:id="${id}"/></w:r>`;
    const note = (type: string, id: number, text: string, attributes = '') =>
      `<w:${type} w:id="${id}" ${attributes}>${paragraph(text)}</w:${type}>`;
    const result = await kinds({
      body: paragraph(`${run('A')}${reference('footnote', 2)}${run(' B')}${reference('endnote', 1)}${run(' C')}${reference('footnote', 1)}`),
      footnotes: `${note('footnote', -1, 'line', 'w:type="separator"')}${note('footnote', 1, 'second')}${note('footnote', 2, 'first')}${note('footnote', 3, 'left behind')}`,
      endnotes: note('endnote', 1, 'at the very end'),
    });
    assert.deepEqual(result, [
      ['paragraph', 'A B C'],
      ['footnote', 'first'],
      ['footnote', 'second'],
      ['footnote', 'at the very end'],
    ]);
  });
});

describe('headers and footers', () => {
  const body = paragraph('Text');
  const field = (name: string) => `<w:fldSimple w:instr=" ${name} ">${run('2')}</w:fldSimple>`;

  it('leaves them out and says so when they hold text', async () => {
    for (const around of [
      { headers: [paragraph('Riverside Surgery, 020 7946 0000')] },
      { footers: ['<w:p/>', paragraph('Version 3')] },
      { headers: [paragraph('DRAFT')] },
      { footers: [`<w:p><w:r><w:pict><v:textbox>${TEXT_BOX('Call before 5 May')}</v:textbox></w:pict></w:r></w:p>`] },
    ]) {
      assert.deepEqual(await read({ body, ...around }), {
        lang: 'en',
        blocks: [{ kind: 'paragraph', text: 'Text' }],
        notes: ['headers-footers-ignored'],
      });
    }
  });

  it('says nothing of an empty one or of a page number', async () => {
    const page = `<w:p>${run('Page ')}${field('PAGE')}${run(' of ')}${field('NUMPAGES')}</w:p>`;
    assert.equal((await read({ body, headers: ['<w:p/>'], footers: [page] })).notes, undefined);
    assert.deepEqual((await read({ body, footers: [page + paragraph('Form 12B')] })).notes, ['headers-footers-ignored']);
  });

  it('reads the document when only its header is broken', async () => {
    assert.deepEqual((await read({ body, headers: ['<w:p>'] })).notes, ['headers-footers-ignored']);
  });
});

describe('links and fields', () => {
  const link = (id: string, content: string) => `<w:hyperlink r:id="${id}" w:history="1">${content}</w:hyperlink>`;
  const mark = (type: string) => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
  const field = (instruction: string, result: string) =>
    `${mark('begin')}<w:r><w:instrText xml:space="preserve"> ${instruction} </w:instrText></w:r>${mark('separate')}${result}${mark('end')}`;

  it('adds the address of a link only when the text does not show it', async () => {
    const links = {
      a: 'https://www.gov.uk/apply',
      b: 'https://www.gov.uk/',
      c: 'mailto:help@example.org?subject=Hi',
      d: 'tel:+448001234567',
      e: 'file:///C:/private/plan.docx',
    };
    const body = [
      link('a', run('Apply online ')) + run('today'),
      link('b', run('www.gov.uk')),
      link('b', run('Visit GOV.UK')),
      link('b', run('www.gov.uk/pay')),
      link('c', run('Write to us')),
      link('c', run('help@example.org')),
      link('d', run('0800 123 4567')),
      link('e', run('our plan')),
      link('missing', run('broken')),
      '<w:hyperlink w:anchor="top">' + run('inside') + '</w:hyperlink>',
    ].map((content) => paragraph(content));
    assert.deepEqual(await texts({ body: body.join(''), links }), [
      'Apply online (https://www.gov.uk/apply) today',
      'www.gov.uk',
      'Visit GOV.UK',
      'www.gov.uk/pay (https://www.gov.uk/)',
      'Write to us (help@example.org)',
      'help@example.org',
      '0800 123 4567',
      'our plan',
      'broken',
      'inside',
    ]);
  });

  it('gives the address once when one link is split in two', async () => {
    const body = paragraph(`${link('a', run('Apply '))}${link('a', run('online', '<w:b/>'))}${run('.')}`);
    assert.deepEqual(await texts({ body, links: { a: 'https://example.org/x' } }), ['Apply online (https://example.org/x).']);
  });

  it('keeps the results of fields and drops their instructions', async () => {
    const nested = field(`IF ${field('MERGEFIELD Sex', run('F'))} = "F"`, run('Mrs'));
    const body =
      paragraph(`${run('Dear ')}${nested}${run(' ')}${field('MERGEFIELD Name', run('Ahmed'))}`) +
      paragraph(`<w:fldSimple w:instr=" REF place ">${run('Room 4')}</w:fldSimple>`) +
      paragraph(field('HYPERLINK "https://example.org/form" \\l "part2"', run('the form')));
    assert.deepEqual(await texts(body), ['Dear Mrs Ahmed', 'Room 4', 'the form (https://example.org/form#part2)']);
  });

  it('leaves out page numbers, which depend on the layout', async () => {
    const entry = (title: string, page: string) =>
      `<w:hyperlink w:anchor="_Toc1">${run(title)}<w:r><w:tab/></w:r>${field('PAGEREF _Toc1 \\h', run(page))}</w:hyperlink>`;
    const body =
      paragraph(`${mark('begin')}<w:r><w:instrText> TOC \\o "1-3" </w:instrText></w:r>${mark('separate')}${entry('Costs', '3')}`) +
      paragraph(entry('Appeals', '12')) +
      paragraph(mark('end')) +
      paragraph(`${run('Page ')}<w:fldSimple w:instr="PAGE">${run('7')}</w:fldSimple>`);
    assert.deepEqual(await texts(body), ['Costs', 'Appeals', 'Page']);
  });

  it('does not lose the document when the end of a field is missing', async () => {
    const body = paragraph(`${run('Start')}${mark('begin')}<w:r><w:instrText>REF x</w:instrText></w:r>`) + paragraph('The rest');
    assert.deepEqual(await texts(body), ['Start', 'The rest']);
  });
});

describe('tracked changes and comments', () => {
  const inserted = (content: string) => `<w:ins w:id="1" w:author="A">${content}</w:ins>`;
  const deleted = (text: string) => `<w:del w:id="2"><w:r><w:delText>${text}</w:delText></w:r></w:del>`;

  it('reads insertions and drops deletions and moved-away text', async () => {
    const body = paragraph(
      `${run('Pay £')}${deleted('40')}${inserted(run('45'))}${run(' by ')}<w:moveFrom>${run('old place')}</w:moveFrom><w:moveTo>${run('12 May')}</w:moveTo>`,
    );
    const result = await read(body);
    assert.deepEqual(result.blocks, [{ kind: 'paragraph', text: 'Pay £45 by 12 May' }]);
    assert.deepEqual(result.notes, ['tracked-changes-accepted']);
  });

  it('joins paragraphs whose break was deleted', async () => {
    const gone = '<w:rPr><w:del w:id="3"/></w:rPr>';
    const body =
      paragraph('You must ', gone) + paragraph('reply.') + paragraph(deleted('All of it.'), gone) + paragraph('End', gone);
    assert.deepEqual(await texts(body), ['You must reply.', 'End']);
  });

  it('drops deleted rows and keeps inserted ones', async () => {
    const row = (text: string, change: string) =>
      `<w:tr><w:trPr>${change}</w:trPr><w:tc>${paragraph(text)}</w:tc></w:tr>`;
    const result = await read(`<w:tbl>${row('gone', '<w:del w:id="1"/>')}${row('new', '<w:ins w:id="2"/>')}</w:tbl>`);
    assert.deepEqual(result.blocks.map((block) => block.text), ['new']);
    assert.deepEqual(result.notes, ['tracked-changes-accepted']);
  });

  it('does not read former properties as present ones', async () => {
    const before = '<w:pPrChange w:id="4"><w:pPr><w:pStyle w:val="Heading1"/><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:pPrChange>';
    assert.deepEqual(await kinds(paragraph('Plain now', before)), [['paragraph', 'Plain now']]);
  });

  it('leaves out a footnote whose reference was deleted', async () => {
    const result = await texts({
      body: paragraph(`${run('Text')}<w:del w:id="1"><w:r><w:footnoteReference w:id="1"/></w:r></w:del>`),
      footnotes: `<w:footnote w:id="1">${paragraph('Old note')}</w:footnote>`,
    });
    assert.deepEqual(result, ['Text']);
  });

  it('says that comments were ignored', async () => {
    const body = paragraph(`<w:commentRangeStart w:id="0"/>${run('Text')}<w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r>`);
    assert.deepEqual(await read(body), {
      lang: 'en',
      blocks: [{ kind: 'paragraph', text: 'Text' }],
      notes: ['comments-ignored'],
    });
  });
});

describe('other ways of writing the same file', () => {
  it('finds the document under another name, with other prefixes and backslashes', async () => {
    const main = xml('document', `<w:body>${paragraph('Found')}</w:body>`).replaceAll('w:', 'ns0:').replace('xmlns:w=', 'xmlns:ns0=');
    const parts = wordParts({ body: '' }).filter((part) => part.name !== 'word/document.xml');
    const rels = parts.find((part) => part.name === '_rels/.rels');
    if (rels) rels.content = String(rels.content).replace('word/document.xml', '/Word/document2.xml');
    const result = await readDocx(zip([...parts, { name: 'word\\document2.xml', content: main, stored: true }]), 'en');
    assert.deepEqual(result.blocks, [{ kind: 'paragraph', text: 'Found' }]);
  });

  it('reads the strict variant of the format', async () => {
    const strict = wordParts({ body: paragraph('Strict') }).map((part) => ({
      ...part,
      content: String(part.content)
        .replaceAll('http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'http://purl.oclc.org/ooxml/wordprocessingml/main')
        .replaceAll('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'http://purl.oclc.org/ooxml/officeDocument/relationships'),
    }));
    assert.deepEqual((await readDocx(zip(strict), 'en')).blocks, [{ kind: 'paragraph', text: 'Strict' }]);
  });

  it('reads parts in UTF-16', async () => {
    const parts = wordParts({ body: paragraph('Zażółć') }).map((part) => {
      if (part.name !== 'word/document.xml') return part;
      const text = String(part.content).replace('UTF-8', 'UTF-16');
      return { ...part, content: new Uint8Array(Buffer.from(`\ufeff${text}`, 'utf16le')) };
    });
    assert.deepEqual((await readDocx(zip(parts), 'pl')).blocks[0]?.text, 'Zażółć');
  });
});
