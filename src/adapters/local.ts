import type { SourceAdapter } from './types';
import { extractHtml, passthrough } from './shared';
export const local: SourceAdapter = {
  id: 'local', name: 'Local', matches: () => false,
  guidance: {
    ja: 'TXT・HTML・Markdownを端末内だけで変換します。本文を外部へ送信しません。',
    en: 'Convert TXT, HTML, and Markdown entirely on your device. Your text is never uploaded.',
  },
  extract: (s, f) => f === 'html' ? extractHtml(s, ['article', 'main', 'body']) : passthrough(s),
};
