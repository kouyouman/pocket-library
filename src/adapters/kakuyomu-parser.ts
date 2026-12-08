/**
 * Adapted from hirsaeki/kakuyomu-downloader, commit c363c5d (MIT).
 * See THIRD_PARTY_NOTICES.md. Uses an inert browser template instead of JSDOM.
 */
import { fragment } from '../lib/xml';
import { parseKakuyomuUrl } from '../lib/kakuyomu-url';

export interface KakuyomuEpisode { id: string; url: string; title: string; groupTitle?: string; selected: boolean }
export interface KakuyomuWork { url: string; workId: string; title: string; author: string; episodes: KakuyomuEpisode[] }
export interface KakuyomuEpisodeContent { title: string; content: string }

const prefixes = { group: 'NewBox_padding', link: 'WorkTocSection_link', title: 'WorkTocSection_title' };
const hasPrefix = (el: Element, prefix: string) => Array.from(el.classList).some(name => name.startsWith(prefix));
const text = (el: Element | null) => el?.textContent?.trim() || '';

export function parseKakuyomuWork(html: string, value: string): KakuyomuWork {
  const work = parseKakuyomuUrl(value);
  if (work.episodeId) throw new Error('work-url-required');
  const root = fragment(html);
  const title = text(root.querySelector('#workTitle, .widget-workTitle')) || text(root.querySelector('h1'));
  const author = text(root.querySelector('.partialGiftWidgetActivityName, #workAuthor-activityName, .widget-workAuthor, [itemprop="author"]')) || root.querySelector('meta[name="author"]')?.getAttribute('content') || '';
  if (!title) throw new Error('work-title-not-found');
  const map = new Map<string, KakuyomuEpisode>();
  function add(link: Element, groupTitle?: string) {
    const href = link.getAttribute('href');
    if (!href || link.getAttribute('aria-disabled') === 'true') return;
    let episode;
    try { episode = parseKakuyomuUrl(new URL(href, work.url).href); } catch { return; }
    if (!episode.episodeId || episode.workId !== work.workId) return;
    const label = Array.from(link.querySelectorAll('*')).find(el => hasPrefix(el, prefixes.title)) || link.querySelector('.widget-toc-episode-titleLabel');
    const copy = link.cloneNode(true) as Element;
    copy.querySelectorAll('time, script, style').forEach(el => el.remove());
    const episodeTitle = text(label || null) || text(copy);
    if (!episodeTitle) return;
    const existing = map.get(episode.url);
    if (!existing || (!existing.groupTitle && groupTitle)) {
      map.set(episode.url, { id: episode.episodeId, url: episode.url, title: episodeTitle, groupTitle, selected: true });
    }
  }
  // Preserve upstream's chapter grouping and duplicate-link handling.
  const groups = Array.from(root.querySelectorAll('div')).filter(el => hasPrefix(el, prefixes.group));
  for (const group of groups) {
    const groupTitle = text(group.querySelector('h3, h4')) || undefined;
    Array.from(group.querySelectorAll('a')).filter(el => hasPrefix(el, prefixes.link)).forEach(link => add(link, groupTitle));
  }
  // Work-scoped URL fallback supports saved and current layouts without hashed CSS names.
  // Reinsert in DOM order, retaining the group metadata discovered above.
  const ordered = new Map<string, KakuyomuEpisode>();
  const links = Array.from(root.querySelectorAll('a[href]'));
  const tocLinks = links.filter(link => hasPrefix(link, prefixes.link) || link.matches('.widget-toc-episode-episodeTitle, .widget-toc-episode-title'));
  const scopedLinks = links.filter(link => link.closest('[id*=toc], [class*=Toc], [class*=toc]'));
  for (const link of tocLinks.length ? tocLinks : scopedLinks.length ? scopedLinks : links) {
    add(link);
    try {
      const url = parseKakuyomuUrl(new URL(link.getAttribute('href')!, work.url).href).url;
      const episode = map.get(url);
      if (episode && !ordered.has(url)) ordered.set(url, episode);
    } catch { /* Non-episode links are irrelevant. */ }
  }
  if (!ordered.size) throw new Error('episodes-not-found');
  return { url: work.url, workId: work.workId, title, author: author.trim(), episodes: [...ordered.values()] };
}

export function parseKakuyomuEpisode(html: string): KakuyomuEpisodeContent {
  const root = fragment(html);
  const title = text(root.querySelector('.widget-episodeTitle, .js-episode-title'));
  const body = root.querySelector('.widget-episodeBody, .js-episode-body');
  if (!body || (!body.textContent?.trim() && !body.querySelector('img'))) throw new Error('episode-unavailable');
  return { title, content: body.innerHTML };
}
