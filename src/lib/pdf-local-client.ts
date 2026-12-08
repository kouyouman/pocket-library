import { PdfImportError, pdfError } from './pdf-error.ts';
import type { PdfExtracted, PdfOptions } from './pdf-reader.ts';

export async function requestLocalPdf(origin: string, bytes: ArrayBuffer, options: PdfOptions): Promise<PdfExtracted> {
  const endpoint = new URL('/pdf', origin);
  if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1' || endpoint.port !== '8787' || endpoint.origin !== origin) throw new Error('pdf-invalid');
  endpoint.searchParams.set('direction', options.direction);
  endpoint.searchParams.set('start', String(options.startPage));
  if (options.endPage !== undefined) endpoint.searchParams.set('end', String(options.endPage));
  endpoint.searchParams.set('margins', options.removeMargins ? '1' : '0');
  options.onProgress?.(0, 0);
  try {
    const response = await fetch(endpoint.href, { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: bytes, credentials: 'omit', signal: options.signal });
    if (response.status === 404 || response.status === 405) throw new Error('pdf-local-restart');
    const result = await response.json();
    if (!response.ok) {
      if (typeof result?.error === 'string' && ['oversized', 'pdf-invalid', 'pdf-no-text', 'pdf-page-range', 'pdf-too-large', 'pdf-password', 'pdf-copy-restricted', 'pdf-local-engine-missing', 'pdf-local-busy'].includes(result.error)) throw new Error(result.error);
      throw new PdfImportError(new Error(typeof result?.detail === 'string' ? result.detail : result?.error || `HTTP ${response.status}`), typeof result?.stage === 'string' ? result.stage : 'local-api', typeof result?.page === 'number' ? result.page : undefined);
    }
    if (!result || typeof result.html !== 'string' || !Number.isInteger(result.importedPages) || result.importedPages < 1 || result.importedPages > 2000) throw new Error('Invalid local PDF response');
    options.onProgress?.(result.importedPages, result.importedPages);
    return result;
  } catch (error) {
    if (options.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    throw pdfError(error, 'local-api');
  }
}
