import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseKakuyomuEpisode, parseKakuyomuWork } from '../src/adapters/kakuyomu-parser';
import { importKakuyomuEpisodes, requestKakuyomuPage } from '../src/lib/kakuyomu-client';
import { renderContent } from '../src/lib/content';
import type { CachedEpisode } from '../src/lib/storage';

const workUrl = 'https://kakuyomu.jp/works/1177354054880000000';
const one = workUrl + '/episodes/1177354054880000001';
const two = workUrl + '/episodes/1177354054880000002';
const toc = `<h1>星の本</h1><div class="partialGiftWidgetActivityName">作者</div>
<a href="${two}">最新話を読む</a>
<div class="NewBox_padding__abc"><h3>第一部</h3>
<a class="WorkTocSection_link__a" href="${one}"><span class="WorkTocSection_title__b">第一話</span></a>
<a class="WorkTocSection_link__a" href="${two}"><span class="WorkTocSection_title__b">第二話</span></a>
<a class="WorkTocSection_link__a" href="${two}"><span class="WorkTocSection_title__b">重複リンク</span></a>
</div><a href="https://kakuyomu.jp/works/1177354054880000099/episodes/1177354054880000098">別作品</a>`;
const body = '<h1 class="widget-episodeTitle">第二話</h1><div class="widget-episodeBody"><p>第12話、<ruby>宇宙<rt>そら</rt></ruby>へ。</p></div>';
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('adapted Kakuyomu parser', () => {
  it('uses TOC order rather than a latest-episode shortcut, retains groups, deduplicates and excludes other works', () => {
    const work = parseKakuyomuWork(toc, workUrl);
    expect(work.title).toBe('星の本'); expect(work.author).toBe('作者');
    expect(work.episodes.map(e => e.url)).toEqual([one, two]);
    expect(work.episodes.map(e => e.groupTitle)).toEqual(['第一部', '第一部']);
  });
  it('falls back to work-scoped episode links without hashed CSS names', () => {
    const work = parseKakuyomuWork(`<h1>本</h1><ol id="toc"><a href="${one}">第一話</a></ol>`, workUrl);
    expect(work.episodes).toHaveLength(1); expect(work.episodes[0].title).toBe('第一話');
  });
  it('keeps ruby and rejects an unavailable body', () => {
    expect(parseKakuyomuEpisode(body).content).toContain('<rt>そら</rt>');
    expect(() => parseKakuyomuEpisode('<h1>本文なし</h1>')).toThrow('episode-unavailable');
  });
  it('does not nest tcy spans during repeated normalization or alter ruby readings', () => {
    const first = renderContent('<p>第12話<ruby>十二<rt>12</rt></ruby></p>', 'html').html;
    expect(first).toContain('<span class="tcy">12</span>');
    expect(first).toContain('<rt>12</rt>');
    expect(renderContent(first, 'html').html).toBe(first);
  });
});

describe('Kakuyomu request and resume', () => {
  it('uses the configured endpoint and canonical URL without credentials', async () => {
    const mock = vi.fn(async () => Response.json({ url: workUrl, html: toc })); vi.stubGlobal('fetch', mock);
    expect(await requestKakuyomuPage('https://api.example', workUrl + '?utm_source=test', new AbortController().signal)).toBe(toc);
    expect(mock).toHaveBeenCalledWith('https://api.example/page', expect.objectContaining({ method: 'POST', credentials: 'omit', body: JSON.stringify({ url: workUrl }) }));
  });
  it('distinguishes an upstream HTTP failure from an API connection failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'source-unavailable', upstreamStatus: 403 }, { status: 502 })));
    await expect(requestKakuyomuPage('https://api.example', workUrl, new AbortController().signal)).rejects.toMatchObject({ message: 'source-unavailable', status: 502, upstreamStatus: 403 });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(requestKakuyomuPage('https://api.example', workUrl, new AbortController().signal)).rejects.toMatchObject({ message: 'api-connection-failed' });
  });
  it('reports a non-JSON gateway response with its HTTP status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<h1>Gateway error</h1>', { status: 503 })));
    await expect(requestKakuyomuPage('https://api.example', workUrl, new AbortController().signal)).rejects.toMatchObject({ message: 'invalid-api-response', status: 503 });
  });
  it('reuses cached text and fetches only a missing episode sequentially', async () => {
    vi.useFakeTimers();
    const mock = vi.fn(async () => Response.json({ url: two, html: body })); vi.stubGlobal('fetch', mock);
    const cached: CachedEpisode = { url: one, title: '第一話', content: '<p>保存済み</p>', savedAt: Date.now() };
    const cache = { get: vi.fn(async (url: string) => url === one ? cached : undefined), put: vi.fn(async () => {}) };
    const progress = vi.fn();
    const pending = importKakuyomuEpisodes({ base: 'https://api.example', work: parseKakuyomuWork(toc, workUrl), signal: new AbortController().signal, cache, onProgress: progress });
    await vi.runAllTimersAsync();
    const result = await pending;
    expect(mock).toHaveBeenCalledTimes(1); expect(cache.put).toHaveBeenCalledTimes(1);
    expect(result.chapters.map(c => c.sourceUrl)).toEqual([one, two]);
    expect(result.chapters[0].content).toContain('保存済み'); expect(result.chapters[1].content).toContain('<rt>そら</rt>');
    expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({ done: 2, total: 2 }));
  });
  it('does not make any request when already cancelled', async () => {
    const mock = vi.fn(); vi.stubGlobal('fetch', mock); const controller = new AbortController(); controller.abort();
    await expect(requestKakuyomuPage('https://api.example', workUrl, controller.signal)).rejects.toThrow();
    expect(mock).not.toHaveBeenCalled();
  });
});
