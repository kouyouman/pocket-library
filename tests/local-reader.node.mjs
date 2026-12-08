import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalReader } from '../scripts/local-reader.mjs';

const origin = 'http://127.0.0.1:8787';
const work = 'https://kakuyomu.jp/works/4852201425154905871';
const page = (target = work, requestOrigin = origin) => new Request(origin + '/page', {
  method: 'POST', headers: { Origin: requestOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify({ url: target }),
});

test('local mode retrieves through the same validated handler without Cloudflare', async () => {
  const seen = [];
  const handler = createLocalReader({ upstream: async input => {
    seen.push(String(input));
    return String(input).endsWith('/robots.txt') ? new Response('User-agent: *\nAllow: /') : new Response('<h1>作品</h1>', { headers: { 'Content-Type': 'text/html' } });
  } });
  const response = await handler(page());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { url: work, html: '<h1>作品</h1>' });
  assert.deepEqual(seen, ['https://kakuyomu.jp/robots.txt', work]);
});

test('local mode retains a robots refusal and does not fetch the work', async () => {
  let count = 0;
  const handler = createLocalReader({ upstream: async () => { count++; return new Response('', { status: 403 }); } });
  const response = await handler(page());
  assert.equal(response.status, 502);
  assert.equal((await response.json()).stage, 'robots');
  assert.equal(count, 1);
});

test('local mode rejects other origins, hosts, methods and proxy targets without upstream requests', async () => {
  const handler = createLocalReader({ upstream: async () => { throw new Error('unexpected upstream'); }, appFetch: async () => { throw new Error('unexpected app fetch'); } });
  assert.equal((await handler(page(work, 'https://evil.example'))).status, 403);
  assert.equal((await handler(new Request('http://evil.example:8787/health'))).status, 403);
  assert.equal((await handler(page('https://127.0.0.1/private'))).status, 400);
  assert.equal((await handler(new Request(origin + '/?url=https://evil.example', { method: 'POST' }))).status, 405);
  assert.equal((await handler(new Request(origin + '/other-file'))).status, 404);
});

test('local mode serves the shared app and sets its local API before module execution', async () => {
  const seen = [];
  const handler = createLocalReader({ appFetch: async (input, init) => {
    seen.push(String(input)); assert.equal(init.redirect, 'manual');
    return new Response('<html><head></head><body><script type="module" src="/pocket-library/assets/app.js"></script></body></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  } });
  const response = await handler(new Request(origin + '/pocket-library/'));
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.ok(html.indexOf('localStorage.setItem') < html.indexOf('type="module"'));
  assert.deepEqual(seen, ['https://kouyouman.github.io/pocket-library/index.html']);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

test('local mode exposes readiness, disables stale offline workers, rejects static redirects and huge assets', async () => {
  const handler = createLocalReader({ appFetch: async () => new Response('', { status: 302, headers: { Location: 'https://elsewhere.example' } }) });
  assert.equal((await (await handler(new Request(origin + '/health'))).json()).mode, 'local');
  assert.equal((await handler(new Request(origin + '/pocket-library/sw.js'))).status, 404);
  assert.equal((await handler(new Request(origin + '/pocket-library/'))).status, 502);
  const huge = createLocalReader({ appFetch: async () => new Response('', { headers: { 'Content-Length': '9000000' } }) });
  assert.equal((await huge(new Request(origin + '/pocket-library/assets/large.js'))).status, 502);
});

test('local mode rate limit resets after a minute', async () => {
  let time = 0;
  const handler = createLocalReader({ now: () => time, upstream: async input => String(input).endsWith('/robots.txt') ? new Response('') : new Response('<p>本文</p>', { headers: { 'Content-Type': 'text/html' } }) });
  for (let i = 0; i < 30; i++) assert.equal((await handler(page())).status, 200);
  assert.equal((await handler(page())).status, 429);
  time = 60001;
  assert.equal((await handler(page())).status, 200);
});

test('local mode serves module workers as JavaScript when upstream sends octet-stream', async () => {
  const handler = createLocalReader({ appFetch: async () => new Response('export const WorkerMessageHandler = {};', { headers: { 'Content-Type': 'application/octet-stream' } }) });
  const response = await handler(new Request(origin + '/pocket-library/assets/pdf.worker.min-test.mjs'));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type'), /^text\/javascript/);
  assert.match(await response.text(), /WorkerMessageHandler/);
});
