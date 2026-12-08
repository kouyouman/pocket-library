import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createLocalPdfHandler } from '../scripts/local-pdf.mjs';
import { requestLocalPdf } from '../src/lib/pdf-local-client.ts';
const root = process.env.POCKET_PDFJS_ROOT || path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
const engine = await import(pathToFileURL(path.join(root, 'legacy/build/pdf.mjs')).href);
const runtime = { engine, assets: { cMapUrl: root + '/cmaps/', standardFontDataUrl: root + '/standard_fonts/' } };
const bytes = new Uint8Array(await readFile(new URL('./fixtures/novel-positioned-vertical.pdf', import.meta.url)));
const origin = 'http://127.0.0.1:8787';
const request = (originHeader = origin, query = '') => new Request(origin + '/pdf' + query, { method: 'POST', headers: { Origin: originHeader, 'Content-Type': 'application/pdf' }, body: bytes.slice() });
const options = () => ({ direction: 'auto' as const, startPage: 1, removeMargins: true, signal: new AbortController().signal });

test('local PDF API parses a real print PDF and returns corrected metadata and chapter text', async () => {
  const handle = createLocalPdfHandler({ origin, loadEngine: async () => runtime });
  const response = await handle(request()); const result = await response.json();
  assert.equal(response.status, 200); assert.equal(result.importedPages, 3);
  assert.equal(result.title, '星を読む'); assert.equal(result.author, 'テスト作者');
  assert.match(result.html, /<h2>１宇宙へ/); assert.match(result.html, /縦書きの本文/);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});
test('local PDF API rejects foreign origins, oversized uploads and invalid parameters before loading the engine', async () => {
  let calls = 0; const handle = createLocalPdfHandler({ origin, loadEngine: async () => { calls++; return runtime; } });
  assert.equal((await handle(request('https://evil.example'))).status, 403);
  const large = new Request(origin + '/pdf', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/pdf', 'Content-Length': String(16 * 1024 * 1024) }, body: bytes.slice() });
  assert.equal((await handle(large)).status, 413);
  assert.equal((await handle(request(origin, '?direction=invalid'))).status, 400);
  assert.equal((await handle(request(origin, '?start=0'))).status, 400); assert.equal(calls, 0);
});
test('local PDF API explains a missing dependency and rejects concurrent jobs', async () => {
  const missing = createLocalPdfHandler({ origin, loadEngine: async () => { throw Object.assign(new Error('missing'), { code: 'MODULE_NOT_FOUND' }); } });
  assert.equal((await (await missing(request())).json()).error, 'pdf-local-engine-missing');
  let release!: (value: typeof runtime) => void;
  const loading = new Promise<typeof runtime>(resolve => { release = resolve; });
  const handle = createLocalPdfHandler({ origin, loadEngine: () => loading });
  const pending = handle(request());
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal((await handle(request())).status, 409);
  release(runtime); assert.equal((await pending).status, 200);
});
test('local PDF browser client sends bytes only to this Mac and imports an actual API result', async () => {
  const original = globalThis.fetch;
  const handle = createLocalPdfHandler({ origin, loadEngine: async () => runtime });
  globalThis.fetch = async (input, init) => {
    assert.equal(new URL(String(input)).pathname, '/pdf'); assert.equal(init?.credentials, 'omit');
    const headers = new Headers(init?.headers); headers.set('Origin', origin);
    return handle(new Request(input, { ...init, headers }));
  };
  try {
    const result = await requestLocalPdf(origin, bytes.slice().buffer, options());
    assert.equal(result.importedPages, 3); assert.match(result.html, /これは縦書き/);
    await assert.rejects(requestLocalPdf('https://external.example', bytes.slice().buffer, options()), /pdf-invalid/);
  } finally { globalThis.fetch = original; }
});
test('local PDF browser client asks for a restart when the old launcher lacks the PDF API', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ error: 'method-not-allowed' }, { status: 405 });
  try { await assert.rejects(requestLocalPdf(origin, bytes.slice().buffer, options()), /pdf-local-restart/); }
  finally { globalThis.fetch = original; }
});
