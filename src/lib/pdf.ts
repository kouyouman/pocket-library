import { pdfError } from './pdf-error';
import { importContent } from './import';
import type { SourceId } from '../types';
import { extractPdf, type PdfOptions } from './pdf-reader';
import { requestLocalPdf } from './pdf-local-client';

export async function importPdf(bytes: ArrayBuffer, name: string, source: SourceId, options: PdfOptions) {
  const local = location.hostname === '127.0.0.1' && location.port === '8787';
  const extracted = local ? await requestLocalPdf(location.origin, bytes, options) : await extractInBrowser(bytes, options);
  const pdfSource = source === 'kakuyomu' ? 'local' : source;
  let result;
  try { result = importContent(extracted.html, 'html', extracted.title || name, pdfSource); }
  catch (error) { throw pdfError(error, 'chapters'); }
  result.title = extracted.title || name;
  result.author = extracted.author || result.author;
  return { ...result, pdf: extracted };
}

async function extractInBrowser(bytes: ArrayBuffer, options: PdfOptions) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs').catch(error => { throw pdfError(error, 'module'); });
  const { default: workerUrl } = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url').catch(error => { throw pdfError(error, 'worker-module'); });
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const base = new URL(import.meta.env.BASE_URL, location.origin);
  return extractPdf(new Uint8Array(bytes), pdfjs, options, {
    cMapUrl: new URL('pdfjs/cmaps/', base).href,
    standardFontDataUrl: new URL('pdfjs/standard_fonts/', base).href,
  });
}
