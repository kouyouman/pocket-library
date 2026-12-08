import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, type WorkerEnv } from '../worker/src/index.ts';
import { robotsAllows } from '../worker/src/robots.ts';
import { parseKakuyomuUrl, apiBase } from '../src/lib/kakuyomu-url.ts';
import { tcyMarkup, japaneseStyles } from '../src/lib/japanese-styles.ts';
import { mergeChapters } from '../src/lib/merge-chapters.ts';
import type { Chapter } from '../src/types.ts';

const work = 'https://kakuyomu.jp/works/1177354054880000000';
const episode = work + '/episodes/1177354054880000001';
const origin = 'https://kouyouman.github.io';
const env: WorkerEnv = { ALLOWED_ORIGINS: origin, RATE_LIMITER: { limit: async () => ({ success: true }) } };
const request = (url = work, options: { origin?: string; method?: string } = {}) => new Request('https://api.example/page', {
  method: options.method || 'POST', headers: { Origin: options.origin ?? origin, 'Content-Type': 'application/json' },
  ...(options.method === 'OPTIONS' ? {} : { body: JSON.stringify({ url }) }),
});

test('canonical work and episode URLs remove tracking parameters', () => {
  assert.equal(parseKakuyomuUrl(work + '/?utm_source=test#toc').url, work);
  assert.equal(parseKakuyomuUrl(episode).episodeId, '1177354054880000001');
});
for (const value of ['http://kakuyomu.jp/works/1177354054880000000', 'https://evil.example/works/1177354054880000000', 'https://kakuyomu.jp.evil.example/works/1177354054880000000', 'https://user:password@kakuyomu.jp/works/1177354054880000000', 'https://kakuyomu.jp:8443/works/1177354054880000000', 'https://kakuyomu.jp/robots.txt', 'https://kakuyomu.jp/works/abc', 'javascript:alert(1)']) {
  test(`reject unsupported target: ${value.replace('user:password@', '')}`, () => assert.throws(() => parseKakuyomuUrl(value)));
}
test('API endpoints allow HTTPS and localhost development, reject credentials and queries', () => {
  assert.equal(apiBase('https://api.example/'), 'https://api.example');
  assert.equal(apiBase('http://localhost:8787'), 'http://localhost:8787');
  for (const value of ['http://api.example', 'https://u:p@api.example', 'https://api.example/?token=x', 'javascript:alert(1)']) assert.throws(() => apiBase(value));
});

test('robots longest rule wins and equal Allow wins', () => {
  const rules = 'User-agent: *\nDisallow: /works/\nAllow: /works/open\nDisallow: /works/tie\nAllow: /works/tie';
  assert.equal(robotsAllows(rules, '/works/closed'), false);
  assert.equal(robotsAllows(rules, '/works/open/1'), true);
  assert.equal(robotsAllows(rules, '/works/tie'), true);
});
test('robots selects this agent over wildcard, supports wildcard and end anchors', () => {
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\nUser-agent: PocketLibrary\nAllow: /works/', '/works/1'), true);
  const rules = 'User-agent: *\nDisallow: /works/*/episodes/*$';
  assert.equal(robotsAllows(rules, '/works/1/episodes/2'), false);
  assert.equal(robotsAllows(rules, '/works/1'), true);
});
test('empty robots rules allow access and unrelated agents do not apply', () => {
  assert.equal(robotsAllows('', '/works/1'), true);
  assert.equal(robotsAllows('User-agent: OtherBot\nDisallow: /', '/works/1'), true);
});
test('an empty agent-specific Disallow is not merged into a following wildcard group', () => {
  assert.equal(robotsAllows('User-agent: PocketLibrary\nDisallow:\n\nUser-agent: *\nDisallow: /', '/works/1'), true);
});

test('Worker returns canonical HTML and never forwards credentials', async () => {
  const seen: string[] = [];
  const handler = createHandler(async (input, init) => {
    const url = String(input); seen.push(url);
    assert.equal(init?.redirect, 'manual'); assert.equal(new Headers(init?.headers).has('Cookie'), false);
    return url.endsWith('/robots.txt') ? new Response('User-agent: *\nAllow: /') : new Response('<h1>作品</h1>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  });
  const response = await handler(request(work + '?tracking=1'), env);
  assert.equal(response.status, 200); assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(await response.json(), { url: work, html: '<h1>作品</h1>' });
  assert.deepEqual(seen, ['https://kakuyomu.jp/robots.txt', work]);
});
test('Worker does not touch upstream for an unapproved origin', async () => {
  let calls = 0; const handler = createHandler(async () => { calls++; return new Response(''); });
  assert.equal((await handler(request(work, { origin: 'https://evil.example' }), env)).status, 403); assert.equal(calls, 0);
});
test('Worker handles preflight without touching upstream', async () => {
  const handler = createHandler(async () => { throw new Error('must not fetch'); });
  assert.equal((await handler(request(work, { method: 'OPTIONS' }), env)).status, 204);
});
test('Worker rejects arbitrary proxy destinations before fetching', async () => {
  const handler = createHandler(async () => { throw new Error('must not fetch'); });
  assert.equal((await handler(request('https://127.0.0.1/private'), env)).status, 400);
});
test('Worker respects the platform rate limiter', async () => {
  const handler = createHandler(async () => { throw new Error('must not fetch'); });
  assert.equal((await handler(request(), { ...env, RATE_LIMITER: { limit: async () => ({ success: false }) } })).status, 429);
});
test('Worker does not fetch a page denied by robots', async () => {
  let calls = 0;
  const handler = createHandler(async () => { calls++; return new Response('User-agent: *\nDisallow: /works/'); });
  const response = await handler(request(), env);
  assert.equal(response.status, 403); assert.deepEqual(await response.json(), { error: 'source-restricted' }); assert.equal(calls, 1);
});
test('Worker caches robots and accepts a 404 robots response', async () => {
  let robotCalls = 0;
  const handler = createHandler(async input => String(input).endsWith('/robots.txt') ? (robotCalls++, new Response('', { status: 404 })) : new Response('<p>本文</p>', { headers: { 'Content-Type': 'text/html' } }));
  assert.equal((await handler(request(), env)).status, 200); assert.equal((await handler(request(episode), env)).status, 200); assert.equal(robotCalls, 1);
});
test('Worker fails closed when robots cannot be checked', async () => {
  let calls = 0; const handler = createHandler(async () => { calls++; return new Response('', { status: 503 }); });
  assert.equal((await handler(request(), env)).status, 502); assert.equal(calls, 1);
});
test('Worker identifies robots HTTP errors before requesting a page', async () => {
  let calls = 0;
  const handler = createHandler(async () => { calls++; return new Response('', { status: 403 }); });
  const response = await handler(request(), env);
  assert.deepEqual(await response.json(), { error: 'source-unavailable', stage: 'robots', upstreamStatus: 403, reason: 'http' });
  assert.equal(calls, 1);
});
test('Worker identifies a page fetch timeout separately from robots', async () => {
  const handler = createHandler(async input => {
    if (String(input).endsWith('/robots.txt')) return new Response('');
    throw new DOMException('timeout', 'TimeoutError');
  });
  const response = await handler(request(), env);
  assert.deepEqual(await response.json(), { error: 'source-unavailable', stage: 'page', reason: 'timeout' });
});
test('Worker reports redirects without following them', async () => {
  const seen: string[] = [];
  const handler = createHandler(async input => { seen.push(String(input)); return new Response('', { status: 302, headers: { Location: 'https://other.example' } }); });
  const response = await handler(request(), env);
  assert.deepEqual(await response.json(), { error: 'source-unavailable', stage: 'robots', upstreamStatus: 302, reason: 'redirect' });
  assert.equal(seen.length, 1);
});
test('Worker rejects non-HTML responses', async () => {
  const handler = createHandler(async input => String(input).endsWith('/robots.txt') ? new Response('') : new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
  assert.equal((await handler(request(), env)).status, 502);
});
test('Worker limits input and output sizes', async () => {
  const handler = createHandler(async input => String(input).endsWith('/robots.txt') ? new Response('') : new Response('x'.repeat(5 * 1024 * 1024 + 1), { headers: { 'Content-Type': 'text/html' } }));
  assert.equal((await handler(request(), env)).status, 413);
  const large = new Request('https://api.example/page', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: 'x'.repeat(2049) });
  assert.equal((await handler(large, env)).status, 413);
});
test('Japanese typography keeps source characters and wraps only small standalone runs', () => {
  assert.equal(tcyMarkup('第12話'), '第<span class="tcy">12</span>話');
  assert.equal(tcyMarkup('2026 NASA12 12.34'), '2026 NASA12 12.34');
  assert.equal(tcyMarkup('本当!?'), '本当<span class="tcy">!?</span>');
  assert.ok(japaneseStyles().includes('text-combine-upright: all'));
});
test('re-import replaces split episodes in place and appends only new episodes', () => {
  const chapter = (id: string, sourceUrl?: string): Chapter => ({ id, sourceUrl, title: id, content: '本文', format: 'text', source: 'kakuyomu', selected: true });
  const old = [chapter('local'), chapter('old-part-1', 'a'), chapter('old-part-2', 'a'), chapter('last', 'b')];
  const fresh = [chapter('new-part-1', 'a'), chapter('new-part-2', 'a'), chapter('new-episode', 'c')];
  assert.deepEqual(mergeChapters(old, fresh).map(c => c.id), ['local', 'new-part-1', 'new-part-2', 'last', 'new-episode']);
});
