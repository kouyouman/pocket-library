import type { SourceAdapter } from './types';
import { extractHtml, passthrough } from './shared';
export const web: SourceAdapter = {
  id: 'web', name: 'Web', matches: () => true,
  guidance: {
    ja: 'サイトごとの利用条件・CORSを一律に判断できないため、URLは出典として保存します。ご自身の文章や利用許可のあるTXT・HTML・Markdownを取り込んでください。',
    en: 'URL is stored as a source reference only: site permissions and CORS vary. Import your own or authorized TXT, HTML, or Markdown files.',
  },
  extract: (s, f) => f === 'html' ? extractHtml(s, ['article', 'main', 'body']) : passthrough(s),
};
