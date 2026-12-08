import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { extractPdf } from '../src/lib/pdf-reader.ts';
import { layoutPdfPage, pdfPageHtml, removePdfMargins, type PdfTextItem, type PdfPageText } from '../src/lib/pdf-layout.ts';

const root = process.env.POCKET_PDFJS_ROOT || path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
const pdfjs = await import(pathToFileURL(path.join(root, 'legacy/build/pdf.mjs')).href);
const assets = { cMapUrl: root + '/cmaps/', standardFontDataUrl: root + '/standard_fonts/' };
const fixture = async (name: string) => new Uint8Array(await readFile(new URL(`./fixtures/${name}.pdf`, import.meta.url)));
const options = () => ({ direction: 'auto' as const, startPage: 1, removeMargins: true, signal: new AbortController().signal });

for (const mode of ['horizontal', 'vertical']) {
  test(`real ${mode} Japanese PDF preserves text order, metadata, chapters and punctuation`, async () => {
    const progress: number[] = [];
    const extracted = await extractPdf(await fixture('novel-' + mode), pdfjs, { ...options(), onProgress: done => progress.push(done) }, assets);
    assert.equal(extracted.title, '星を読む'); assert.equal(extracted.author, 'テスト作者');
    assert.deepEqual(extracted.directions, [mode]); assert.equal(extracted.importedPages, 2);
    assert.match(extracted.html, /これは[縦横]書きの本文です。宇宙を見上げました。/);
    assert.ok(extracted.html.indexOf('宇宙を見上げました') < extracted.html.indexOf(mode === 'vertical' ? '次の列' : '次の行'));
    assert.equal((extracted.html.match(/<h2>/g) || []).length, 2);
    assert.ok(!extracted.html.includes('小説家になろう'));
    assert.ok(!extracted.html.includes('︒'));
    assert.deepEqual(progress, [0, 1, 2]);
  });
}
test('PDF page range imports only the selected page and keeps margins when requested', async () => {
  const extracted = await extractPdf(await fixture('novel-horizontal'), pdfjs, { ...options(), startPage: 2, endPage: 2, removeMargins: false }, assets);
  assert.equal(extracted.importedPages, 1); assert.equal(extracted.totalPages, 2);
  assert.ok(!extracted.html.includes('第1話')); assert.ok(extracted.html.includes('第2話')); assert.ok(extracted.html.includes('小説家になろう'));
});
test('image-only, corrupt, password and copy-restricted PDFs report explicit errors', async () => {
  await assert.rejects(extractPdf(await fixture('image-only'), pdfjs, options(), assets), /pdf-no-text/);
  await assert.rejects(extractPdf(new TextEncoder().encode('not a pdf'), pdfjs, options(), assets), /pdf-invalid/);
  await assert.rejects(extractPdf(await fixture('password'), pdfjs, options(), assets), /pdf-password/);
  await assert.rejects(extractPdf(await fixture('copy-restricted'), pdfjs, options(), assets), /pdf-copy-restricted/);
});
test('invalid page ranges fail before or after loading as appropriate', async () => {
  await assert.rejects(extractPdf(await fixture('novel-horizontal'), pdfjs, { ...options(), startPage: 0 }, assets), /pdf-page-range/);
  await assert.rejects(extractPdf(await fixture('novel-horizontal'), pdfjs, { ...options(), endPage: 3 }, assets), /pdf-page-range/);
});
test('PDF extraction supports cancellation between pages without returning partial text', async () => {
  const controller = new AbortController();
  await assert.rejects(extractPdf(await fixture('novel-horizontal'), pdfjs, { ...options(), signal: controller.signal, onProgress: done => { if (done === 1) controller.abort(); } }, assets), error => error instanceof DOMException && error.name === 'AbortError');
});
const item = (str: string, x: number, y: number, vertical = false, size = 12): PdfTextItem => ({ str, dir: vertical ? 'ttb' : 'ltr', transform: [size, 0, 0, size, x, y], width: str.length * size, height: str.length * size, fontName: vertical ? 'v' : 'h', hasEOL: false });
const page = (items: PdfTextItem[]): PdfPageText => ({ page: 1, width: 600, height: 800, viewport: [1, 0, 0, 1, 0, 0], items, styles: { v: { vertical: true }, h: { vertical: false } } });
test('layout sorts out-of-order horizontal fragments without inserting spaces into Japanese', () => {
  const result = layoutPdfPage(page([item('次の行', 50, 120), item('後半', 98, 100), item('前半本文', 50, 100)]));
  assert.deepEqual(result.lines.map(line => line.text), ['前半本文後半', '次の行']);
});
test('layout sorts vertical columns right-to-left and characters top-to-bottom', () => {
  const result = layoutPdfPage(page([item('左列', 250, 80, true), item('下', 300, 104, true), item('右列', 300, 80, true)]));
  assert.deepEqual(result.lines.map(line => line.text), ['右列下', '左列']);
});
test('short kana ruby is attached only when a unique base run matches its position', () => {
  const result = layoutPdfPage(page([item('宇宙', 300, 80, true), item('そら', 308, 80, true, 6), item('星を読みます', 270, 80, true)]));
  assert.equal(result.rubyCount, 1);
  assert.match(pdfPageHtml(result), /<ruby>宇宙<rp>（<\/rp><rt>そら<\/rt>/);
});
test('unmatched small text is kept and HTML-like text is escaped', () => {
  const result = layoutPdfPage(page([item('<script>', 50, 100), item('小さな文字', 60, 140, false, 6)]));
  assert.match(pdfPageHtml(result), /&lt;script&gt;/);
  assert.match(pdfPageHtml(result), /小さな文字/);
});
test('margin removal preserves body numbers and chapter headings', () => {
  const a = layoutPdfPage(page([item('1', 300, 790), item('2026', 50, 300), item('第1話', 50, 40)]));
  const [result] = removePdfMargins([a]);
  assert.deepEqual(result.lines.map(line => line.text), ['第1話', '2026']);
});

test('PDF failures preserve the processing stage and safe diagnostic details', async () => {
  const { PdfImportError, pdfErrorDetail } = await import('../src/lib/pdf-error.ts');
  const engine = { getDocument: () => { throw new Error('Worker could not start'); } } as unknown as typeof pdfjs;
  await assert.rejects(extractPdf(await fixture('novel-horizontal'), engine, options(), assets), error => {
    assert.ok(error instanceof PdfImportError);
    assert.equal(error.stage, 'open');
    assert.match(pdfErrorDetail(error), /Worker could not start/);
    return true;
  });
});

test('positioned vertical print PDFs are detected without vertical font metadata', async () => {
  const result = await extractPdf(await fixture('novel-positioned-vertical'), pdfjs, options(), assets);
  assert.equal(result.totalPages, 3);
  assert.equal(result.title, '星を読む'); assert.equal(result.author, 'テスト作者');
  assert.deepEqual(result.directions, ['horizontal', 'vertical']);
  assert.match(result.html, /これは縦書きの本文です。宇宙を見上げました。/);
  assert.match(result.html, /<h2>１宇宙へ<\/h2>/); assert.match(result.html, /<h2>２地上へ<\/h2>/);
  assert.ok(!result.html.includes('<p>1</p>')); assert.ok(!result.html.includes('<p>2</p>'));
});
test('untagged upright glyphs are sorted by vertical geometry even out of stream order', () => {
  const data = page([item('き', 300, 142), item('縦', 300, 100), item('書', 300, 128), item('に', 300, 114), item('左', 270, 100)]);
  const result = layoutPdfPage(data);
  assert.equal(result.direction, 'vertical'); assert.equal(result.lines[0].text, '縦に書き');
});
