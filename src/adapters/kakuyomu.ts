import type { SourceAdapter } from './types';
import { extractHtml, passthrough } from './shared';
import { fragment } from '../lib/xml';
export const kakuyomu: SourceAdapter = {
  id: 'kakuyomu', name: 'カクヨム', matches: u => /(^|\.)kakuyomu\.jp$/.test(u.hostname),
  policyUrl: 'https://kakuyomu.jp/legal/tos',
  guidance: {
    ja: '本文取得を許可する公開APIを確認できていないため、自動取得は行いません。ご自身の原稿や許諾を得た本文・ファイルを取り込んでください。有料・認証コンテンツの取得には対応しません。',
    en: 'No public API authorizing full-text retrieval has been verified, so automated fetching is disabled. Import your own writing or text/files you have permission to use. Paid and authenticated content is not fetched.',
  },
  extract: (s, f) => {
    if (f !== 'html') return passthrough(s);
    const root = fragment(s);
    const extracted = extractHtml(s, ['.widget-episodeBody', '.js-episode-body', 'article', 'main'], '#workTitle, .widget-workTitle', '#workAuthor-activityName, .widget-workAuthor');
    return {
      ...extracted,
      chapterTitle: root.querySelector('.widget-episodeTitle, .js-episode-title')?.textContent?.trim() || extracted.title,
      author: extracted.author || root.querySelector('meta[name="author"]')?.getAttribute('content') || undefined,
    };
  },
};
