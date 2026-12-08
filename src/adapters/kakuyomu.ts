import type { SourceAdapter } from './types';
import { extractHtml, passthrough } from './shared';
import { fragment } from '../lib/xml';
export const kakuyomu: SourceAdapter = {
  id: 'kakuyomu', name: 'カクヨム', matches: u => /(^|\.)kakuyomu\.jp$/.test(u.hostname),
  policyUrl: 'https://kakuyomu.jp/legal/tos',
  guidance: {
    ja: '作品URLから話を選択して取り込めます。取得用APIへの接続が必要です。保存HTML・TXTからの取り込みにも対応しています。',
    en: 'Select episodes from a work URL using a configured retrieval API. Saved HTML and TXT imports are also supported.',
  },
  extract: (s, f) => {
    if (f !== 'html') return passthrough(s);
    const root = fragment(s);
    const extracted = extractHtml(s, ['.widget-episodeBody', '.js-episode-body', 'article', 'main'], '#workTitle, .widget-workTitle', '#workAuthor-activityName, .widget-workAuthor, .partialGiftWidgetActivityName');
    return {
      ...extracted,
      chapterTitle: root.querySelector('.widget-episodeTitle, .js-episode-title')?.textContent?.trim() || extracted.title,
      author: extracted.author || root.querySelector('meta[name="author"]')?.getAttribute('content') || undefined,
    };
  },
};
