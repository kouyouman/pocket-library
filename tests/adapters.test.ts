import { describe, expect, it } from 'vitest';
import { kakuyomu } from '../src/adapters/kakuyomu';
import { narou } from '../src/adapters/narou';
import { importContent } from '../src/lib/import';

// Synthetic saved-document fixtures, not downloaded novel text.
describe('Kakuyomu saved-file adapter', () => {
  it('separates work metadata and episode title and retains ruby', () => {
    const html = '<nav>サイトのナビ</nav><a id="workTitle">星の本</a><a id="workAuthor-activityName">作者</a><h1 class="widget-episodeTitle">第一話</h1><div class="widget-episodeBody"><p><ruby>宇宙<rt>そら</rt></ruby>へ</p></div><footer>フッター</footer>';
    const extracted = kakuyomu.extract(html, 'html');
    expect(extracted.title).toBe('星の本'); expect(extracted.chapterTitle).toBe('第一話'); expect(extracted.author).toBe('作者');
    const book = importContent(html, 'html', 'saved', 'kakuyomu');
    expect(book.chapters[0].title).toBe('第一話'); expect(book.chapters[0].content).toContain('<rt>そら</rt>');
    expect(book.chapters[0].content).not.toContain('サイトのナビ'); expect(book.chapters[0].content).not.toContain('フッター');
  });
  it('accepts authorized plain text without HTML extraction', () => { expect(kakuyomu.extract('自分の原稿', 'text').content).toBe('自分の原稿'); });
});

describe('Narou saved-file adapter', () => {
  it('handles the legacy saved HTML layout', () => {
    const book = importContent('<div class="novel_title">本の名前</div><div class="novel_writername">作者</div><div class="novel_subtitle">第一話</div><div id="novel_honbun"><p>本文</p></div><nav>メニュー</nav>', 'html', 'saved', 'narou');
    expect(book.title).toBe('本の名前'); expect(book.author).toBe('作者'); expect(book.chapters[0].title).toBe('第一話');
    expect(book.chapters[0].content).toContain('本文'); expect(book.chapters[0].content).not.toContain('メニュー');
  });
  it('separates preface, main text and afterword into selectable chapters', () => {
    const html = '<h1 class="p-novel__title">第二話</h1><div class="p-novel__text p-novel__text--preface"><p>前書きの内容</p></div><div class="p-novel__text"><p>本編の内容</p></div><div class="p-novel__text p-novel__text--afterword"><p>後書きの内容</p></div>';
    const book = importContent(html, 'html', 'saved', 'narou');
    expect(book.chapters.map(c => c.title)).toEqual(['前書き / Preface', '第二話', '後書き / Afterword']);
    expect(book.chapters[1].content).toContain('本編の内容'); expect(book.chapters[1].content).not.toContain('前書きの内容');
  });
  it('keeps all text in authorized TXT input', () => { expect(narou.extract('本文\nあとがき', 'text').content).toBe('本文\nあとがき'); });
  it('does not create empty chapters for blank notes', () => {
    const book = importContent('<h1 class="p-novel__title">第一話</h1><div id="novel_p"><p><br/></p></div><div id="novel_honbun"><p>本文</p></div><div id="novel_a"> </div>', 'html', 'saved', 'narou');
    expect(book.chapters).toHaveLength(1); expect(book.chapters[0].title).toBe('第一話');
  });
});
