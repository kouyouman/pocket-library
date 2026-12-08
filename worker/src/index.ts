import { parseKakuyomuUrl } from '../../src/lib/kakuyomu-url.ts';
import { robotsAllows } from './robots.ts';

export interface WorkerEnv {
  ALLOWED_ORIGINS: string;
  RATE_LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> };
}
type Fetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
const MAX_HTML_BYTES = 5 * 1024 * 1024;
const HEADERS = { 'User-Agent': 'PocketLibrary/0.2 (personal EPUB reader)', Accept: 'text/html,application/xhtml+xml' };
export function createHandler(upstream: Fetcher = fetch, now: () => number = Date.now) {
  let robots: { text: string; expires: number } | undefined;
  const robotsText = async (onResponse: (status: number) => void) => {
    if (robots && robots.expires > now()) return robots.text;
    const response = await upstream('https://kakuyomu.jp/robots.txt', { redirect: 'manual', headers: HEADERS, signal: AbortSignal.timeout(15000) });
    onResponse(response.status);
    if (!response.ok && response.status !== 404) throw new Error('source-unavailable');
    const text = response.status === 404 ? '' : await readLimited(response, 256 * 1024);
    robots = { text, expires: now() + 600000 };
    return text;
  };
  return async (request: Request, env: WorkerEnv): Promise<Response> => {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
    const cors: Record<string, string> = { Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });
    if (!origin || !allowed.includes(origin)) return json(403, { error: 'origin-not-allowed' });
    cors['Access-Control-Allow-Origin'] = origin;
    cors['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    cors['Access-Control-Allow-Headers'] = 'Content-Type';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (new URL(request.url).pathname !== '/page') return json(404, { error: 'not-found' });
    if (request.method !== 'POST') return json(405, { error: 'method-not-allowed' });
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json(415, { error: 'invalid-request' });
    let stage: 'request' | 'rate-limit' | 'robots' | 'page' = 'request';
    let upstreamStatus: number | undefined;
    try {
      const input = await readLimited(request, 2048);
      let url;
      try { url = parseKakuyomuUrl(JSON.parse(input).url); } catch { return json(400, { error: 'invalid-kakuyomu-url' }); }
      if (!env.RATE_LIMITER) return json(503, { error: 'rate-limiter-unconfigured' });
      stage = 'rate-limit';
      const limit = await env.RATE_LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') || origin });
      if (!limit.success) return json(429, { error: 'rate-limited' });
      stage = 'robots';
      if (!robotsAllows(await robotsText(status => { upstreamStatus = status; }), new URL(url.url).pathname)) return json(403, { error: 'source-restricted' });
      stage = 'page'; upstreamStatus = undefined;
      const response = await upstream(url.url, { redirect: 'manual', headers: HEADERS, signal: AbortSignal.timeout(15000) });
      upstreamStatus = response.status;
      if (!response.ok) return json(response.status === 429 ? 429 : 502, { error: response.status === 429 ? 'rate-limited' : 'source-unavailable', upstreamStatus: response.status, stage });
      if (!/^(text\/html|application\/xhtml\+xml)(?:;|$)/i.test(response.headers.get('Content-Type') || '')) return json(502, { error: 'invalid-content-type' });
      const html = await readLimited(response, MAX_HTML_BYTES);
      return json(200, { url: url.url, html });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      const reason = error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name) ? 'timeout' : upstreamStatus && upstreamStatus >= 300 && upstreamStatus < 400 ? 'redirect' : upstreamStatus && upstreamStatus >= 400 ? 'http' : 'fetch-or-processing';
      return json(code === 'too-large' ? 413 : 502, { error: code === 'too-large' ? 'too-large' : 'source-unavailable', stage, upstreamStatus, reason });
    }
  };
}

async function readLimited(source: Request | Response, limit: number): Promise<string> {
  if (Number(source.headers.get('Content-Length')) > limit) throw new Error('too-large');
  const reader = source.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = []; let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      length += value.length;
      if (length > limit) { await reader.cancel(); throw new Error('too-large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export default { fetch: createHandler() };
