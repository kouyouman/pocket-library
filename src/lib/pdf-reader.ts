import { adaptNarouPdf } from '../adapters/narou-pdf.ts';
import { pdfError } from './pdf-error.ts';
import type { getDocument } from 'pdfjs-dist';
import { layoutPdfPage, pdfPageHtml, removePdfMargins, type PdfDirection, type PdfPageLayout, type PdfTextItem } from './pdf-layout.ts';
import { xml } from './xml.ts';

export interface PdfOptions {
  direction: PdfDirection;
  startPage: number;
  endPage?: number;
  removeMargins: boolean;
  signal: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}
export interface PdfExtracted {
  html: string; title?: string; author?: string; totalPages: number; importedPages: number;
  directions: string[]; rubyCount: number; skippedPages: number;
}
export interface PdfEngine { getDocument: typeof getDocument }
const COPY_PERMISSION = 16;
const abortError = () => new DOMException('Cancelled', 'AbortError');

export async function extractPdf(bytes: Uint8Array, engine: PdfEngine, options: PdfOptions, assets?: { cMapUrl: string; standardFontDataUrl: string }): Promise<PdfExtracted> {
  if (options.signal.aborted) throw abortError();
  if (!Number.isInteger(options.startPage) || options.startPage < 1 || (options.endPage !== undefined && (!Number.isInteger(options.endPage) || options.endPage < options.startPage))) throw new Error('pdf-page-range');
  if (!new TextDecoder('ascii').decode(bytes.subarray(0, 1024)).includes('%PDF-')) throw new Error('pdf-invalid');
  let stage = 'open'; let currentPage: number | undefined;
  let task;
  try { task = engine.getDocument({ data: bytes, ...assets, cMapPacked: true, isEvalSupported: false, useWasm: false, isOffscreenCanvasSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: true, enableXfa: false, verbosity: 0 }); }
  catch (error) { throw pdfError(error, stage); }
  const abort = () => { void task.destroy(); };
  options.signal.addEventListener('abort', abort, { once: true });
  try {
    const doc = await task.promise;
    const end = options.endPage ?? doc.numPages;
    if (options.startPage > doc.numPages || end > doc.numPages || end - options.startPage + 1 > 2000) throw new Error('pdf-page-range');
    stage = 'permissions';
    const permissions = await doc.getPermissions();
    if (permissions && !permissions.includes(COPY_PERMISSION)) throw new Error('pdf-copy-restricted');
    stage = 'metadata';
    const metadata = await doc.getMetadata().catch(() => undefined);
    const info = metadata?.info as Record<string, unknown> | undefined;
    const clean = (value: unknown) => typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 500) : undefined;
    const title = clean(info?.Title); const author = clean(info?.Author);
    const pages: PdfPageLayout[] = [];
    let count = 0; let characters = 0; let skippedPages = 0;
    const outlines = new Map<number, string>();
    stage = 'outline';
    const outline = await doc.getOutline().catch(() => null);
    const pending = [...(outline || [])]; let bookmarks = 0;
    while (pending.length && bookmarks++ < 2000) {
      if (options.signal.aborted) throw abortError();
      const item = pending.shift()!; pending.unshift(...item.items);
      try {
        const dest = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest;
        if (!dest) continue;
        const pageIndex = typeof dest[0] === 'number' ? dest[0] : await doc.getPageIndex(dest[0]);
        if (pageIndex + 1 >= options.startPage && pageIndex + 1 <= end && !outlines.has(pageIndex + 1)) outlines.set(pageIndex + 1, item.title.trim());
      } catch { /* Broken bookmarks do not prevent text extraction. */ }
    }
    options.onProgress?.(0, end - options.startPage + 1);
    for (let number = options.startPage; number <= end; number++) {
      if (options.signal.aborted) throw abortError();
      currentPage = number; stage = 'page';
      const page = await doc.getPage(number);
      try {
        stage = 'text';
        const content = await page.getTextContent();
        const items = content.items.filter((item): item is PdfTextItem => 'str' in item);
        characters += items.reduce((n, item) => n + item.str.length, 0);
        if (characters > 20 * 1024 * 1024 || items.length > 50000) throw new Error('pdf-too-large');
        const viewport = page.getViewport({ scale: 1 });
        stage = 'layout';
        const layout = layoutPdfPage({ page: number, width: viewport.width, height: viewport.height, viewport: viewport.transform, items, styles: content.styles }, options.direction);
        if (!layout.lines.length) skippedPages++;
        pages.push(layout);
      } finally { try { page.cleanup(); } catch { /* Keep the original extraction error when a page was destroyed. */ } }
      options.onProgress?.(++count, end - options.startPage + 1);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (!characters) throw new Error('pdf-no-text');
    stage = 'paragraphs'; currentPage = undefined;
    const adapted = adaptNarouPdf(pages, title, author);
    const cleaned = options.removeMargins ? removePdfMargins(adapted.pages) : adapted.pages;
    const html = cleaned.map(page => {
      const heading = outlines.get(page.page);
      const body = pdfPageHtml(page);
      // A PDF bookmark and printed heading can describe the same chapter.
      return heading && body && page.lines[0]?.text.replace(/\s/g, '') !== heading.replace(/\s/g, '') ? `<h2>${xml(heading)}</h2>\n${body}` : body;
    }).join('\n');
    if (!cleaned.some(page => page.lines.length)) throw new Error('pdf-no-text');
    return { html, title: adapted.title, author: adapted.author, totalPages: doc.numPages, importedPages: pages.length, directions: [...new Set(pages.map(page => page.direction))], rubyCount: pages.reduce((n, page) => n + page.rubyCount, 0), skippedPages };
  } catch (error) {
    if (options.signal.aborted) throw abortError();
    const name = error instanceof Error ? error.name : '';
    if (name === 'PasswordException') throw new Error('pdf-password');
    if (name === 'InvalidPDFException' || name === 'MissingPDFException') throw new Error('pdf-invalid');
    throw pdfError(error, stage, currentPage);
  } finally {
    options.signal.removeEventListener('abort', abort);
    await task.destroy().catch(() => {});
  }
}
