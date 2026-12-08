import { parseKakuyomuEpisode, parseKakuyomuWork, type KakuyomuWork } from '../adapters/kakuyomu-parser';
import { makeChapter, type Chapter } from '../types';
import { renderContent, splitHtml, plainText } from './content';
import { apiBase, parseKakuyomuUrl } from './kakuyomu-url';
import type { CachedEpisode } from './storage';

interface Cache {
  get(url: string): Promise<CachedEpisode | undefined>;
  put(record: CachedEpisode): Promise<void>;
}
export interface ImportProgress { done: number; total: number; title: string; cached: boolean }
export interface ImportedKakuyomuBook { title: string; author: string; sourceUrl: string; chapters: Chapter[] }

export function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('Cancelled', 'AbortError')); return; }
    const abort = () => { clearTimeout(timer); signal.removeEventListener('abort', abort); reject(new DOMException('Cancelled', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export class KakuyomuRequestError extends Error {
  constructor(code: string, readonly status?: number, readonly upstreamStatus?: number, readonly stage?: string, readonly reason?: string) {
    super(code);
    this.name = 'KakuyomuRequestError';
  }
}

export async function requestKakuyomuPage(base: string, value: string, signal: AbortSignal): Promise<string> {
  const url = parseKakuyomuUrl(value).url;
  const endpoint = apiBase(base);
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`${endpoint}/page`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }), credentials: 'omit', signal: controller.signal });
    let result: { error?: string; url?: string; html?: string; upstreamStatus?: number; stage?: string; reason?: string };
    try { result = await response.json(); }
    catch { throw new KakuyomuRequestError('invalid-api-response', response.status); }
    if (!result || typeof result !== 'object') throw new KakuyomuRequestError('invalid-api-response', response.status);
    if (!response.ok) throw new KakuyomuRequestError(typeof result.error === 'string' ? result.error : 'source-unavailable', response.status, typeof result.upstreamStatus === 'number' ? result.upstreamStatus : undefined, ['request', 'rate-limit', 'robots', 'page'].includes(result.stage || '') ? result.stage : undefined, ['timeout', 'redirect', 'http', 'fetch-or-processing'].includes(result.reason || '') ? result.reason : undefined);
    if (result.url !== url || typeof result.html !== 'string' || result.html.length > 5 * 1024 * 1024) throw new Error('invalid-response');
    return result.html;
  } catch (error) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (controller.signal.aborted) throw new Error('request-timeout');
    if (error instanceof TypeError) throw new KakuyomuRequestError('api-connection-failed');
    throw error;
  } finally { clearTimeout(timeout); signal.removeEventListener('abort', abort); }
}

export async function loadKakuyomuWork(base: string, value: string, signal: AbortSignal): Promise<KakuyomuWork> {
  const url = parseKakuyomuUrl(value);
  const workUrl = `https://kakuyomu.jp/works/${url.workId}`;
  return parseKakuyomuWork(await requestKakuyomuPage(base, workUrl, signal), workUrl);
}

export async function importKakuyomuEpisodes(options: {
  base: string; work: KakuyomuWork; signal: AbortSignal; cache: Cache;
  refresh?: boolean; onProgress?: (progress: ImportProgress) => void;
}): Promise<ImportedKakuyomuBook> {
  const { base, work, signal, cache, refresh, onProgress } = options;
  const selected = work.episodes.filter(episode => episode.selected);
  if (!selected.length) throw new Error('no-episodes-selected');
  const chapters: Chapter[] = [];
  let done = 0;
  let characters = 0;
  for (const episode of selected) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const target = parseKakuyomuUrl(episode.url);
    if (target.workId !== work.workId || !target.episodeId) throw new Error('invalid-kakuyomu-url');
    let item = refresh ? undefined : await cache.get(target.url).catch(() => undefined);
    const cached = !!item;
    onProgress?.({ done, total: selected.length, title: episode.title, cached });
    if (!item) {
      // One request at a time, including a gap after the TOC request; no automatic retries.
      await abortableDelay(2100, signal);
      const parsed = parseKakuyomuEpisode(await requestKakuyomuPage(base, target.url, signal));
      const safe = renderContent(parsed.content, 'html', true).html;
      if (!plainText(safe)) throw new Error('episode-unavailable');
      item = { url: target.url, title: parsed.title || episode.title, content: safe, savedAt: Date.now() };
      await cache.put(item).catch(() => { /* Import still works when local cache storage is unavailable. */ });
    }
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    characters += item.content.length;
    if (characters > 40 * 1024 * 1024) throw new Error('book-too-large');
    const parts = splitHtml(item.content);
    const chapterTitle = episode.groupTitle ? `${episode.groupTitle} — ${item.title}` : item.title;
    parts.forEach((part, i) => chapters.push({
      ...makeChapter(`${chapterTitle}${parts.length > 1 ? ` (${i + 1}/${parts.length})` : ''}`, part, 'html', 'kakuyomu'),
      sourceUrl: target.url,
    }));
    done++;
    onProgress?.({ done, total: selected.length, title: episode.title, cached });
  }
  return { title: work.title, author: work.author, sourceUrl: work.url, chapters };
}
