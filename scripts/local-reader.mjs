import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createLocalPdfHandler } from './local-pdf.mjs';
import { createHandler } from '../worker/src/index.ts';

const APP_PATH = '/pocket-library/';
const APP_HOST = 'https://kouyouman.github.io';
export function createLocalReader({ origin = 'http://127.0.0.1:8787', upstream = fetch, appFetch = fetch, now = Date.now } = {}) {
  let count = 0;
  let windowStart = now();
  const retrieve = createHandler(upstream, now);
  const localPdf = createLocalPdfHandler({ origin });
  const env = {
    ALLOWED_ORIGINS: origin,
    RATE_LIMITER: { limit: async () => {
      if (now() - windowStart >= 60000) { windowStart = now(); count = 0; }
      return { success: ++count <= 30 };
    } },
  };
  return async request => {
    const url = new URL(request.url);
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const json = (status, data) => Response.json(data, { status, headers });
    if (url.origin !== origin) return json(403, { error: 'host-not-allowed' });
    if (url.pathname === '/page') return retrieve(request, env);
    if (url.pathname === '/pdf') return localPdf(request);
    if (!['GET', 'HEAD'].includes(request.method)) return json(405, { error: 'method-not-allowed' });
    if (request.headers.get('Origin') && request.headers.get('Origin') !== origin) return json(403, { error: 'origin-not-allowed' });
    if (url.pathname === '/health') return json(200, { status: 'ready', mode: 'local', pdf: 'local' });
    if (url.pathname === '/') return new Response(null, { status: 302, headers: { ...headers, Location: origin + APP_PATH } });
    // Only this application's static files can be downloaded. Never accept an arbitrary proxy URL.
    if (!url.pathname.startsWith(APP_PATH) || !/^\/pocket-library\/[a-zA-Z0-9_./-]*$/.test(url.pathname)) return json(404, { error: 'not-found' });
    if (url.pathname === APP_PATH + 'sw.js') return json(404, { error: 'offline-cache-disabled-for-local-mode' });
    try {
      const path = url.pathname === APP_PATH ? APP_PATH + 'index.html' : url.pathname;
      const response = await appFetch(APP_HOST + path, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
      if (!response.ok) return json(502, { error: 'app-download-failed', upstreamStatus: response.status });
      if (Number(response.headers.get('Content-Length')) > 8 * 1024 * 1024) return json(502, { error: 'app-file-too-large' });
      const reader = response.body?.getReader();
      const chunks = []; let length = 0;
      if (reader) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            length += value.length;
            if (length > 8 * 1024 * 1024) { await reader.cancel(); return json(502, { error: 'app-file-too-large' }); }
            chunks.push(value);
          }
        } finally { reader.releaseLock(); }
      }
      let body = Buffer.concat(chunks);
      // Module workers require a JavaScript MIME type, even if the static host sends octet-stream.
      const contentType = /\.m?js$/.test(path) ? 'text/javascript; charset=utf-8' : response.headers.get('Content-Type') || 'application/octet-stream';
      if (path === APP_PATH + 'index.html') {
        if (!/^text\/html(?:;|$)/i.test(contentType)) return json(502, { error: 'invalid-app-page' });
        // The local origin has its own storage. Configure older published app versions too.
        const bootstrap = '<script>try{localStorage.setItem("pocket-kakuyomu-api",location.origin)}catch{}</script>';
        body = Buffer.from(body.toString('utf8').replace('</head>', bootstrap + '</head>'));
      }
      return new Response(request.method === 'HEAD' ? null : body, { headers: { ...headers, 'Content-Type': contentType } });
    } catch { return json(502, { error: 'app-download-failed' }); }
  };
}

export async function startLocalReader({ port = 8787, openBrowser = false } = {}) {
  const origin = `http://127.0.0.1:${port}`;
  const handle = createLocalReader({ origin });
  const server = createServer(async (incoming, outgoing) => {
    if (incoming.headers.host !== `127.0.0.1:${port}`) { outgoing.writeHead(403); outgoing.end('Invalid host'); return; }
    try {
      const controller = new AbortController();
      incoming.once('aborted', () => controller.abort());
      outgoing.once('close', () => { if (!outgoing.writableEnded) controller.abort(); });
      const init = { method: incoming.method, headers: incoming.headers, signal: controller.signal };
      if (!['GET', 'HEAD'].includes(incoming.method || 'GET')) { init.body = Readable.toWeb(incoming); init.duplex = 'half'; }
      const request = new Request(new URL(incoming.url || '/', origin), init);
      const response = await handle(request);
      if (request.method === 'POST' && response.status >= 400) {
        const error = await response.clone().json().catch(() => ({}));
        console.error(`取得失敗: ${error.error || 'unknown'} / ${error.stage || ''} / HTTP ${error.upstreamStatus || response.status}`);
      }
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
      else outgoing.end();
    } catch { outgoing.writeHead(500, { 'Content-Type': 'application/json' }); outgoing.end('{"error":"local-server-error"}'); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  const url = origin + APP_PATH;
  console.log(`Pocket Library: ${url}\n取得はこのMacから行います。この画面を閉じると停止します。\n終了: Control + C`);
  if (openBrowser && process.platform === 'darwin') spawn('open', [url], { stdio: 'ignore' }).on('error', () => {});
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startLocalReader({ openBrowser: process.argv.includes('--open') }).catch(error => {
    console.error(error.code === 'EADDRINUSE' ? '8787番ポートは使用中です。既に起動したPocket Libraryを確認してください。' : `起動できませんでした: ${error.message}`);
    process.exitCode = 1;
  });
}
