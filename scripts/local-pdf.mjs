import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { extractPdf } from '../src/lib/pdf-reader.ts';
import { PdfImportError } from '../src/lib/pdf-error.ts';

const require = createRequire(import.meta.url);
const MAX_BYTES = 15 * 1024 * 1024;
async function loadPdfEngine() {
  const root = path.dirname(require.resolve('pdfjs-dist/package.json'));
  const engine = await import(pathToFileURL(path.join(root, 'legacy/build/pdf.mjs')).href);
  return { engine, assets: { cMapUrl: root + '/cmaps/', standardFontDataUrl: root + '/standard_fonts/' } };
}
export function createLocalPdfHandler({ origin, loadEngine = loadPdfEngine }) {
  let busy = false;
  return async request => {
    const json = (status, value) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    if (request.headers.get('Origin') !== origin) return json(403, { error: 'origin-not-allowed' });
    if (request.method !== 'POST') return json(405, { error: 'method-not-allowed' });
    if (!/^application\/(pdf|octet-stream)(?:;|$)/i.test(request.headers.get('Content-Type') || '')) return json(415, { error: 'pdf-invalid' });
    if (Number(request.headers.get('Content-Length')) > MAX_BYTES) return json(413, { error: 'oversized' });
    if (busy) return json(409, { error: 'pdf-local-busy' });
    busy = true;
    try {
      const url = new URL(request.url);
      const direction = url.searchParams.get('direction') || 'auto';
      if (!['auto', 'vertical', 'horizontal'].includes(direction)) return json(400, { error: 'pdf-invalid' });
      const startPage = Number(url.searchParams.get('start') || '1');
      const endValue = url.searchParams.get('end');
      const endPage = endValue ? Number(endValue) : undefined;
      if (!Number.isInteger(startPage) || startPage < 1 || (endPage !== undefined && (!Number.isInteger(endPage) || endPage < startPage))) return json(400, { error: 'pdf-page-range' });
      const reader = request.body?.getReader();
      if (!reader) return json(400, { error: 'pdf-invalid' });
      const parts = []; let size = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > MAX_BYTES) { await reader.cancel(); return json(413, { error: 'oversized' }); }
          parts.push(value);
        }
      } finally { reader.releaseLock(); }
      if (request.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      const bytes = new Uint8Array(size); let offset = 0;
      for (const part of parts) { bytes.set(part, offset); offset += part.length; }
      let runtime;
      try { runtime = await loadEngine(); }
      catch (error) {
        if (error?.code === 'MODULE_NOT_FOUND' || error?.code === 'ERR_MODULE_NOT_FOUND') return json(503, { error: 'pdf-local-engine-missing' });
        throw new PdfImportError(error, 'local-module');
      }
      const result = await extractPdf(bytes, runtime.engine, { direction, startPage, endPage, removeMargins: url.searchParams.get('margins') !== '0', signal: request.signal }, runtime.assets);
      return json(200, result);
    } catch (error) {
      if (request.signal.aborted) return json(499, { error: 'pdf-cancelled' });
      if (error instanceof PdfImportError) return json(422, { error: error.message, stage: error.stage, page: error.page, detail: error.detail });
      return json(422, { error: error instanceof Error ? error.message : 'pdf-invalid' });
    } finally { busy = false; }
  };
}
