import type { PdfPageLayout } from '../lib/pdf-layout.ts';

/** Narou print PDFs store the ncode and the publisher in PDF metadata. */
export function adaptNarouPdf(pages: PdfPageLayout[], title?: string, author?: string) {
  const detected = /^N\d+[A-Z]+$/i.test(title || '') && /ヒナプロジェクト|hinaproject/i.test(author || '');
  if (!detected) return { pages, title, author };
  const cover = pages[0]?.page === 1 ? pages[0].lines : [];
  const coverTitle = cover[0]?.text.trim();
  const coverAuthor = cover[1]?.text.trim();
  return {
    title: coverTitle && coverTitle.length <= 200 ? coverTitle : undefined,
    author: coverAuthor && coverAuthor.length <= 80 && !/hinaproject|https?:/i.test(coverAuthor) ? coverAuthor : undefined,
    pages: pages.map(page => ({ ...page, lines: page.lines.map((line, index, all) => {
      const next = all[index + 1];
      const chapterNumber = /^[\d０-９]+[^\d０-９]*[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(line.text);
      const separated = next && page.direction === 'vertical' && line.x - next.x > line.size * 2.5;
      return index === 0 && line.text.length <= 60 && chapterNumber && separated ? { ...line, heading: true } : line;
    }) })),
  };
}
