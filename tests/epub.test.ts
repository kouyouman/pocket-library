import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { generateEpub } from '../src/lib/epub';
import { makeBook, makeChapter } from '../src/types';

// A real 1x1 PNG, avoiding dependence on canvas in jsdom.
const image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGZkAAAAASUVORK5CYII=';
const cover = Uint8Array.from(atob(image), c => c.charCodeAt(0));
function example() {
  const book = makeBook(); book.title = '日本語 & <宇宙>'; book.author = '著者テスト';
  book.chapters = [makeChapter('第二章', '漢字《かんじ》\n\n🚀'), makeChapter('第一章', '<p>本文 &amp; 続き</p>', 'html'), { ...makeChapter('除外', '出力しない'), selected: false }];
  return book;
}
async function read(book = example()) { const bytes = await generateEpub(book, cover); return { bytes, zip: await JSZip.loadAsync(bytes) }; }
function parse(value: string) { const doc = new DOMParser().parseFromString(value, 'application/xml'); expect(doc.querySelector('parsererror')).toBeNull(); return doc; }

describe('EPUB3 packaging', () => {
  it('stores mimetype first, uncompressed, without an extra field', async () => {
    const { bytes } = await read(); const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50); expect(view.getUint16(8, true)).toBe(0);
    expect(view.getUint16(28, true)).toBe(0);
    expect(new TextDecoder().decode(bytes.slice(30, 38))).toBe('mimetype');
    expect(new TextDecoder().decode(bytes.slice(38, 58))).toBe('application/epub+zip');
  });
  it('has valid XML, container, metadata, nav, spine and cover references', async () => {
    const { zip } = await read();
    for (const file of Object.values(zip.files).filter(f => /\.(xml|opf|xhtml|ncx)$/.test(f.name))) parse(await file.async('string'));
    const container = parse(await zip.file('META-INF/container.xml')!.async('string'));
    expect(container.querySelector('rootfile')!.getAttribute('full-path')).toBe('EPUB/package.opf');
    const opf = parse(await zip.file('EPUB/package.opf')!.async('string'));
    expect(opf.documentElement.getAttribute('version')).toBe('3.0');
    for (const item of opf.querySelectorAll('manifest item')) expect(zip.file(`EPUB/${item.getAttribute('href')}`)).not.toBeNull();
    for (const item of opf.querySelectorAll('spine itemref')) expect(opf.querySelector(`manifest item[id="${item.getAttribute('idref')}"]`)).not.toBeNull();
    expect(opf.querySelector('[properties="cover-image"]')?.getAttribute('media-type')).toBe('image/png');
  });
  it('follows the selected chapter order in NAV and NCX', async () => {
    const { zip } = await read();
    const nav = parse(await zip.file('EPUB/nav.xhtml')!.async('string'));
    expect(Array.from(nav.querySelectorAll('#toc li a')).map(n => n.textContent)).toEqual(['第二章', '第一章']);
    const ncx = parse(await zip.file('EPUB/toc.ncx')!.async('string'));
    expect(Array.from(ncx.querySelectorAll('navLabel text')).map(n => n.textContent)).toEqual(['第二章', '第一章']);
    expect(await zip.file('EPUB/nav.xhtml')!.async('string')).not.toContain('除外');
  });
  it('outputs UTF-8 Japanese, ruby and supplementary characters', async () => {
    const { zip } = await read();
    const raw = await zip.file('EPUB/text/chapter-1-1.xhtml')!.async('uint8array');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    expect(text).toContain('encoding="UTF-8"'); expect(text).toContain('<rt>かんじ</rt>'); expect(text).toContain('🚀');
  });
  it('sets vertical writing and RTL, and horizontal writing and LTR independently', async () => {
    for (const direction of ['vertical', 'horizontal'] as const) {
      const book = example(); book.direction = direction;
      const { zip } = await read(book);
      expect(await zip.file('EPUB/styles.css')!.async('string')).toContain(`writing-mode: ${direction === 'vertical' ? 'vertical-rl' : 'horizontal-tb'}`);
      expect(parse(await zip.file('EPUB/package.opf')!.async('string')).querySelector('spine')!.getAttribute('page-progression-direction')).toBe(direction === 'vertical' ? 'rtl' : 'ltr');
    }
  });
  it('excludes images by default and packages embedded PNG when requested', async () => {
    const book = example(); book.chapters = [makeChapter('絵', `<p>絵</p><img src="data:image/png;base64,${image}" alt="図">`, 'html')];
    const excluded = await read(book); expect(excluded.zip.file('EPUB/images/c1-1.png')).toBeNull();
    book.excludeImages = false;
    const included = await read(book); expect(included.zip.file('EPUB/images/c1-1.png')).not.toBeNull();
    expect(await included.zip.file('EPUB/text/chapter-1-1.xhtml')!.async('string')).toContain('../images/c1-1.png');
  });
  it('splits long chapters and adds every part to the TOC', async () => {
    const book = example(); book.chapters = [makeChapter('長編', '長い文章🚀'.repeat(16000))];
    const { zip } = await read(book);
    const files = Object.keys(zip.files).filter(n => /^EPUB\/text\/.*xhtml$/.test(n));
    expect(files.length).toBeGreaterThan(1);
    expect(parse(await zip.file('EPUB/nav.xhtml')!.async('string')).querySelectorAll('#toc li')).toHaveLength(files.length);
    for (const name of files) parse(await zip.file(name)!.async('string'));
  });
  it('rejects missing titles, empty selections and empty body chapters', async () => {
    const book = example(); book.title = '';
    await expect(generateEpub(book, cover)).rejects.toThrow('missing-title');
    book.title = '本'; book.chapters = [];
    await expect(generateEpub(book, cover)).rejects.toThrow('no-chapters');
    book.chapters = [makeChapter('章', '<script>bad()</script>', 'html')];
    await expect(generateEpub(book, cover)).rejects.toThrow('empty-chapter');
  });
});
