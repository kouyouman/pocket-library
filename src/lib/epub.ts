import JSZip from 'jszip';
import type { Book } from '../types';
import { renderContent, splitHtml, plainText } from './content';
import { xml } from './xml';
import { japaneseStyles } from './japanese-styles';

const declaration = '<?xml version="1.0" encoding="UTF-8"?>\n';
const xhtml = (title: string, body: string, language: string, css = 'styles.css', horizontalPage = false) => `${declaration}<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${language}" lang="${language}"${horizontalPage ? ' class="horizontal-page"' : ''}><head><meta charset="utf-8"/><title>${xml(title)}</title><link rel="stylesheet" type="text/css" href="${css}"/></head><body>${body}</body></html>`;

export function bookCss(direction: Book['direction']): string {
  return `@charset "UTF-8";
html { -epub-writing-mode: ${direction === 'vertical' ? 'vertical-rl' : 'horizontal-tb'}; -webkit-writing-mode: ${direction === 'vertical' ? 'vertical-rl' : 'horizontal-tb'}; writing-mode: ${direction === 'vertical' ? 'vertical-rl' : 'horizontal-tb'}; }
${japaneseStyles()}
html.horizontal-page { writing-mode: horizontal-tb; -epub-writing-mode: horizontal-tb; -webkit-writing-mode: horizontal-tb; }
body { margin: 5%; font-family: serif; line-height: 1.8; color: #000; background: #fff; overflow-wrap: anywhere; }
p { margin: 0 0 1em; text-indent: 1em; }
h1,h2,h3 { line-height: 1.5; break-after: avoid; }
h1 { font-size: 1.4em; } h2 { font-size: 1.2em; }
.source-note { font-size: .7em; margin-block-start: 2em; text-indent: 0; overflow-wrap: anywhere; }
ruby { ruby-position: over; } rt { font-size: 0.5em; }
img { max-width: 100%; max-height: 95vh; object-fit: contain; }
pre { white-space: pre-wrap; } table { border-collapse: collapse; } td,th { border: 1px solid; padding: .25em; }
.cover { writing-mode: horizontal-tb; -epub-writing-mode: horizontal-tb; -webkit-writing-mode: horizontal-tb; text-align: center; margin: 0; } .cover img { width: 100%; height: auto; }
nav { writing-mode: horizontal-tb; -epub-writing-mode: horizontal-tb; -webkit-writing-mode: horizontal-tb; }
`;
}

export async function generateEpub(book: Book, coverPng: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  if (!book.title.trim()) throw new Error('missing-title');
  const selected = book.chapters.filter(c => c.selected);
  if (!selected.length) throw new Error('no-chapters');
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', `${declaration}<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  zip.file('EPUB/styles.css', bookCss(book.direction));
  zip.file('EPUB/images/cover.png', coverPng);
  zip.file('EPUB/cover.xhtml', xhtml(book.title, `<div class="cover"><img src="images/cover.png" alt="${xml(book.title)}"/></div>`, book.language, 'styles.css', true));
  const files: { id: string; href: string; title: string }[] = [];
  const imageManifest: string[] = [];
  selected.forEach((chapter, index) => {
    const rendered = renderContent(chapter.content, chapter.format, book.excludeImages, `c${index + 1}`);
    if (!plainText(rendered.html) && !rendered.images.length) throw new Error('empty-chapter');
    rendered.images.forEach((image, j) => {
      zip.file(`EPUB/images/${image.name}`, image.data, { base64: true });
      imageManifest.push(`<item id="img-${index}-${j}" href="images/${image.name}" media-type="${image.mime}"/>`);
    });
    const chunks = splitHtml(rendered.html);
    chunks.forEach((chunk, part) => {
      const title = (chapter.title.trim() || `${book.language === 'ja' ? '章' : 'Chapter'} ${index + 1}`) + (chunks.length > 1 ? ` (${part + 1}/${chunks.length})` : '');
      const id = `chapter-${index + 1}-${part + 1}`;
      const href = `text/${id}.xhtml`;
      files.push({ id, href, title });
      const source = chapter.sourceUrl && /^https:\/\/kakuyomu\.jp\/works\/\d+\/episodes\/\d+$/.test(chapter.sourceUrl)
        ? `<p class="source-note"><a href="${xml(chapter.sourceUrl)}">${book.language === 'ja' ? '出典：カクヨム' : 'Source: Kakuyomu'}</a></p>` : '';
      zip.file(`EPUB/${href}`, xhtml(title, `<h1>${xml(title)}</h1>${chunk}${source}`, book.language, '../styles.css'));
    });
  });
  const tocLabel = book.language === 'ja' ? '目次' : 'Contents';
  zip.file('EPUB/nav.xhtml', xhtml(tocLabel, `<nav epub:type="toc" id="toc"><h1>${tocLabel}</h1><ol>${files.map(f => `<li><a href="${f.href}">${xml(f.title)}</a></li>`).join('')}</ol></nav><nav epub:type="landmarks" hidden="hidden"><h2>${book.language === 'ja' ? '案内' : 'Guide'}</h2><ol><li><a epub:type="cover" href="cover.xhtml">${book.language === 'ja' ? '表紙' : 'Cover'}</a></li><li><a epub:type="bodymatter" href="${files[0].href}">${tocLabel}</a></li></ol></nav>`, book.language, 'styles.css', true));
  const uid = `urn:uuid:${book.id}`;
  // NCX supplements EPUB3 navigation for simpler embedded readers.
  zip.file('EPUB/toc.ncx', `${declaration}<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="${book.language}"><head><meta name="dtb:uid" content="${xml(uid)}"/><meta name="dtb:depth" content="1"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head><docTitle><text>${xml(book.title)}</text></docTitle><navMap>${files.map((f, i) => `<navPoint id="nav-${i + 1}" playOrder="${i + 1}"><navLabel><text>${xml(f.title)}</text></navLabel><content src="${f.href}"/></navPoint>`).join('')}</navMap></ncx>`);
  zip.file('EPUB/package.opf', `${declaration}<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" prefix="rendition: http://www.idpf.org/vocab/rendition/#"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">${xml(uid)}</dc:identifier><dc:title>${xml(book.title.trim())}</dc:title>${book.author.trim() ? `<dc:creator>${xml(book.author.trim())}</dc:creator>` : ''}<dc:language>${book.language}</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')}</meta><meta property="rendition:layout">reflowable</meta><meta name="cover" content="cover-image"/>${book.sourceUrl ? `<dc:source>${xml(book.sourceUrl)}</dc:source>` : ''}</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="styles.css" media-type="text/css"/><item id="cover-image" href="images/cover.png" media-type="image/png" properties="cover-image"/><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>${files.map(f => `<item id="${f.id}" href="${f.href}" media-type="application/xhtml+xml"/>`).join('')}${imageManifest.join('')}</manifest><spine toc="ncx" page-progression-direction="${book.direction === 'vertical' ? 'rtl' : 'ltr'}"><itemref idref="cover"/><itemref idref="nav"/>${files.map(f => `<itemref idref="${f.id}"/>`).join('')}</spine></package>`);
  return new Uint8Array(await zip.generateAsync({ type: 'arraybuffer', mimeType: 'application/epub+zip', compression: 'DEFLATE', compressionOptions: { level: 6 } }));
}

export function epubFilename(title: string): string { return (title.trim().replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').slice(0, 100) || 'book') + '.epub'; }
