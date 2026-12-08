import { describe, expect, it } from 'vitest';
import { decodeText, formatForFile, importContent } from '../src/lib/import';
import { headingSections, plainText, renderContent, splitHtml } from '../src/lib/content';
import { sourceForUrl, adapters } from '../src/adapters';
import { xml } from '../src/lib/xml';

describe('encoding and import', () => {
  it('decodes UTF-8 Japanese and supplementary characters without loss', () => {
    const value = '日本語と𠮷、🚀';
    expect(decodeText(new TextEncoder().encode(value).buffer)).toBe(value);
  });
  it('detects Shift_JIS without a BOM', () => {
    expect(decodeText(new Uint8Array([0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea]).buffer)).toBe('日本語');
  });
  it('detects UTF-16 BOMs', () => {
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x41, 0, 0x42, 0]).buffer)).toBe('AB');
    expect(decodeText(new Uint8Array([0xfe, 0xff, 0, 0x41, 0, 0x42]).buffer)).toBe('AB');
  });
  it('rejects corrupt explicitly selected UTF-8', () => {
    expect(() => decodeText(new Uint8Array([0xff]).buffer, 'utf-8')).toThrow();
  });
  it('supports extensions and rejects non-text formats', () => {
    expect(formatForFile('BOOK.MD')).toBe('markdown');
    expect(formatForFile('a.xhtml')).toBe('html');
    expect(() => formatForFile('book.pdf')).toThrow();
  });
  it('splits Markdown by headings', () => {
    const result = importContent('# 第一章\n\n本文\n\n# 第二章\n\n続き', 'markdown', '本', 'local');
    expect(result.chapters.map(c => c.title)).toEqual(['第一章', '第二章']);
    expect(plainText(result.chapters[1].content)).toBe('続き');
  });
  it('extracts Aozora metadata and keeps credits', () => {
    const result = importContent('<h1 class="title">作品</h1><h2 class="author">著者</h2><div class="main_text"><p>本文<ruby>漢字<rt>かんじ</rt></ruby></p></div><div class="bibliographical_information">入力：読者</div>', 'html', 'file', 'aozora');
    expect(result.title).toBe('作品'); expect(result.author).toBe('著者');
    expect(result.chapters.map(c => c.content).join('')).toContain('入力：読者');
    expect(result.chapters[0].content).toContain('<rt>かんじ</rt>');
  });
});

describe('safe XHTML and ruby', () => {
  it('converts explicit and implicit Aozora ruby', () => {
    const { html } = renderContent('漢字《かんじ》と｜宇宙《そら》と |星《ほし》', 'text');
    expect(html).toContain('<ruby>漢字<rp>（</rp><rt>かんじ</rt>');
    expect(html).toContain('<ruby>宇宙<rp>（</rp><rt>そら</rt>');
    expect(html).toContain('<ruby>星<rp>（</rp><rt>ほし</rt>');
  });
  it('preserves HTML ruby and escapes XML entities', () => {
    const html = renderContent('<p>A &amp; B&nbsp;<ruby>空<rt>そら</rt></ruby><br></p>', 'html').html;
    expect(html).toContain('&amp;'); expect(html).not.toContain('&nbsp;'); expect(html).toContain('<rt>そら</rt>');
  });
  it('removes scripts, events, unsafe links and external resources', () => {
    const html = renderContent('<script>alert(1)</script><p onclick="alert(1)">ok</p><iframe src="https://x.test"></iframe><a href="javascript:alert(1)">link</a><img src="https://x.test/a.png">', 'html', false).html;
    expect(html).toBe('<p>ok</p>link');
  });
  it('retains literal HTML as text in plain text mode', () => { expect(renderContent('<script>test</script>', 'text').html).toContain('&lt;script&gt;'); });
  it('removes XML-invalid characters and lone surrogates', () => { expect(xml('A\u0000\u0001\ud800B🚀')).toBe('AB🚀'); });
  it('splits huge paragraphs without losing Unicode text or ruby', () => {
    const value = '日本語🚀'.repeat(15000);
    const chunks = splitHtml(renderContent(value, 'text').html);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.map(plainText).join('')).toBe(value);
    for (const chunk of chunks) expect(new DOMParser().parseFromString(`<div>${chunk}</div>`, 'application/xml').querySelector('parsererror')).toBeNull();
  });
  it('separates headings without including duplicated heading text', () => {
    expect(headingSections('<h1>A</h1><p>one</p><h2>B</h2><p>two</p>', 'book')).toEqual([{ title: 'A', content: '<p>one</p>' }, { title: 'B', content: '<p>two</p>' }]);
  });
});

describe('source policy boundaries', () => {
  it('uses independent adapters for the known services', () => {
    for (const [url, id] of [['https://www.aozora.gr.jp/cards/1/', 'aozora'], ['https://gutenberg.org/ebooks/11', 'gutenberg'], ['https://kakuyomu.jp/works/1', 'kakuyomu'], ['https://ncode.syosetu.com/n1/', 'narou'], ['https://example.com/article', 'web']]) expect(sourceForUrl(url).id).toBe(id);
    expect(adapters.map(a => a.id)).toHaveLength(6);
  });
  it('does not treat lookalike hosts as trusted sources', () => { expect(sourceForUrl('https://kakuyomu.jp.example.com/').id).toBe('web'); });
  it('rejects executable URLs and credentials', () => {
    expect(() => sourceForUrl('javascript:alert(1)')).toThrow();
    expect(() => sourceForUrl('https://user:pass@example.com')).toThrow();
  });
});
